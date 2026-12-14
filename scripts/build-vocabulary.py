"""Extend the existing model without renumbering words or changing old vectors."""
import argparse
from collections import defaultdict
import gzip
import hashlib
import json
from pathlib import Path
import runpy

import numpy as np

DATA = Path(__file__).resolve().parents[1] / 'data'
WIKI = runpy.run_path(str(Path(__file__).with_name('build-wiktionary-relations.py')))
FASTTEXT_SHA = '17c57e0f68189d74590d4e48370f3f96515e63d0a9f66f035c7eaa09a89dd025'
WIKI_SHA = '1d176ad7247c339481d9b2926b7105bd285820c8de21f927e4be4eb2ff4288f2'


def read(name):
    return json.loads((DATA / name).read_text(encoding='utf-8'))


def verify(path, expected):
    with path.open('rb') as raw:
        if hashlib.file_digest(raw, 'sha256').hexdigest() != expected:
            raise ValueError(f'Unexpected source: {path}')


def encode(data):
    return json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()


def asset(name, blob):
    (DATA / name).write_bytes(blob)
    return dict(file=name, bytes=len(blob), sha256=hashlib.sha256(blob).hexdigest())


def project(model, fit, rows):
    reference = np.array([fit[w] for w in model['words'][:model['referenceWords']]], dtype=np.float64)
    mean = reference.mean(axis=0)
    centered = reference - mean
    _, axes = np.linalg.eigh(centered.T @ centered)
    axes = axes[:, -model['removedComponents']:]
    vectors = np.array(rows, dtype=np.float64) - mean
    vectors -= (vectors @ axes) @ axes.T
    if not np.all(np.isfinite(vectors)) or np.any(np.linalg.norm(vectors, axis=1) == 0):
        raise ValueError('Invalid fastText row')
    return np.rint(127 * vectors / np.abs(vectors).max(axis=1, keepdims=True)).astype(np.int8)


def calibrate(model, lemmas, dictionary, rows):
    # Match the reference vocabulary used by build-supplement.py.
    index = {word: i for i, word in enumerate(model['words'])}
    reference, seen = [], set()
    for word, i in index.items():
        lemma = lemmas.get(word, word)
        if lemma not in seen and (word in dictionary or lemma in dictionary):
            seen.add(lemma)
            reference.append(index.get(lemma, i))
            if len(reference) == 12000:
                break
    base = np.concatenate([np.fromfile(DATA / 'fasttext' / shard['file'], dtype=np.int8).reshape(-1, 300)
                           for shard in model['shards']])
    ref = base[reference].astype(np.float32)
    ref /= np.linalg.norm(ref, axis=1, keepdims=True)
    cutoffs = []
    for start in range(0, len(rows), 512):
        batch = rows[start:start+512].astype(np.float32)
        batch /= np.linalg.norm(batch, axis=1, keepdims=True)
        local = np.partition(batch @ ref.T, -120, axis=1)[:, -120]
        cutoffs.extend(round(float(x), 6) for x in np.clip(local, .22, .30))
    return cutoffs


def dictionary_forms(dump, known, dictionary):
    # Wiktionary also lists abbreviations, diminutives and language codes as
    # forms. Only accept explicit inflections of an unambiguous lemma.
    tags = {'singular', 'plural', 'participle', 'imperative', 'comparative', 'superlative',
            'nominative', 'accusative', 'genitive', 'dative', 'subjunctive', 'indicative'}
    headwords = set(dictionary)
    candidates = defaultdict(set)
    parts = defaultdict(set)
    for word, entry in WIKI['read_entries'](dump):
        headwords.add(word)
        parts[word].add(entry['pos'])
        for record in entry.get('forms', []):
            if not tags.intersection(record.get('tags', [])) or not WIKI['usable'](record):
                continue
            form = WIKI['key'](record['form'])
            if form != word and form not in known and WIKI['WORD'].fullmatch(form):
                candidates[form].add(word)
    aliases = {}
    for form, targets in sorted(candidates.items()):
        if len(targets) == 1 and form not in headwords:
            lemma = next(iter(targets))
            if len(parts[lemma]) == 1:
                aliases[form] = lemma
    return headwords, aliases


def build(source, dump):
    verify(source, FASTTEXT_SHA)
    verify(dump, WIKI_SHA)
    model = read('fasttext/manifest.json')
    base = model['words']
    forms = read('relationships/forms.json')['groups']
    lemmas = {base[i]: lemma for lemma, *ids in forms for i in ids}
    language = read('relationships/wiktionary.json')
    known = set(base + read('fasttext/supplement-v5.json')['words']) | set(lemmas.values())
    known.update(w for edge in language['relations']['compound'] for w in edge)
    for groups in read('relationships/direct.json').values():
        for word, others in groups:
            known.update([word, *others])
    old = read('lexicon.json')
    dictionary = {w for group in old['synonyms'] + old['associations'] for w in group}
    headwords, candidates = dictionary_forms(dump, known, dictionary)

    # Keep only attested headwords with observed vectors in the complete export.
    wanted = {w for w in headwords - known if WIKI['WORD'].fullmatch(w)}
    fit_words = set(base[:model['referenceWords']])
    fit, raw = {}, {}
    with gzip.open(source, 'rb') as stream:
        next(stream)
        for line in stream:
            token, _, values = line.partition(b' ')
            word = token.decode().lower()
            if word in fit_words and word not in fit:
                fit[word] = np.fromstring(values, sep=' ', dtype=np.float32)
            if word in wanted and word not in raw:
                raw[word] = np.fromstring(values, sep=' ', dtype=np.float32)
    words = list(raw)
    print(f'{len(words)} additional headwords', flush=True)
    supported = known | set(words)
    aliases = {form: lemma for form, lemma in candidates.items() if lemma in supported}

    # Extend only edges touching a new concept. Existing pairs retain their evidence.
    canonical = dict(lemmas)
    canonical.update(language['compoundPlurals'])
    canonical.update({w: w for w in language['independentForms']})
    spellings = defaultdict(set)
    for word in supported:
        spellings[canonical.get(word, word)].add(word)
    edges, _ = WIKI['extract'](dump, base + sorted(supported - set(base)),
                               lambda w: canonical.get(w, w), spellings)
    added = set(words)
    relations = {kind: [pair for pair in pairs if added.intersection(pair)]
                 for kind, pairs in edges.items() if kind != 'definition'}
    vectors = project(model, fit, list(raw.values()))
    cutoffs = calibrate(model, lemmas, dictionary, vectors)
    meta = dict(words=words, cutoffs=cutoffs)
    language_data = gzip.compress(encode(dict(aliases=aliases, relations=relations)), compresslevel=6, mtime=0)
    assets = dict(count=len(words), forms=len(aliases),
                  metadata=asset('fasttext/vocabulary-v8.json', encode(meta)),
                  vectors=asset('fasttext/vocabulary-v8.i8', vectors.tobytes()),
                  language=asset('relationships/vocabulary-v8.bin', language_data))
    (DATA / 'fasttext/vocabulary-v8.js').write_text('export const VOCABULARY = ' + json.dumps(assets, indent=2) + ';\n')
    print(assets)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('dump', type=Path)
    args = parser.parse_args()
    build(args.source, args.dump)
