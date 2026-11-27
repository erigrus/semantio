"""Extract compact German lexical relations from a Kaikki deWiktionary JSONL gzip."""
import argparse
from collections import defaultdict
import gzip
import hashlib
import json
from pathlib import Path
import re
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data/relationships'
SOURCE = 'https://kaikki.org/dewiktionary/raw-wiktextract-data.jsonl.gz'
WORD = re.compile(r'[a-zäöüß]{3,24}')
ETYM_TOKEN = re.compile(r'[a-zäöüßA-ZÄÖÜẞ]{3,24}')
SKIP_TAGS = {'archaic', 'dated', 'obsolete', 'outdated', 'rare', 'figurative', 'regional',
             'dialectal', 'derogatory', 'humorous', 'form-of', 'alt-of'}
CONTENT_POS = {'noun', 'verb', 'adj', 'adv'}
IGNORE = set('alle andere auch dabei dadurch dazu dessen diese durch etwa etwas gegen gehören haben häufig '
             'ihre insbesondere jeder keine können meist meistens mehr mehrere müssen neben oder ohne sehr '
             'sein seinen sich sowie stehen teil unter verwenden viele während weit werden wieder worden zeigen '
             'zwei zwischen'.split())
LINKAGE = {'hypernyms': 'kind', 'meronyms': 'part', 'holonyms': 'part', 'antonyms': 'contrast',
           'synonyms': 'synonym'}
# The adjective is conflated with the unrelated verb "heißen" in the older forms index.
INDEPENDENT_FORMS = {'heiß'}


def key(word):
    return unicodedata.normalize('NFC', word).lower()


def usable(record):
    return not (SKIP_TAGS & set(record.get('tags', ())))


def read_entries(path):
    with gzip.open(path, 'rb') as stream:
        for line in stream:
            if b'"lang_code": "de"' not in line and b'"lang_code":"de"' not in line:
                continue
            entry = json.loads(line)
            if entry.get('lang_code') != 'de' or entry.get('pos') not in CONTENT_POS or not usable(entry):
                continue
            word = key(entry['word'])
            senses = entry.get('senses', ())
            if WORD.fullmatch(word) and any(usable(sense) and sense.get('glosses') for sense in senses):
                yield word, entry


def add(edges, kind, a, b):
    if a != b:
        edges[kind].add(tuple(sorted((a, b))))


def compounds(word, etymologies, known, canonical, spellings):
    for description in etymologies:
        if not re.search(r'\b(?:determinativ|kopulativ)?kompositum\b', description, re.I):
            continue
        # Require both constituents in the attested analysis and reconstruct the complete word.
        parts = re.split(r'\s+und\s+|\s*\+\s*', description)
        if len(parts) < 2:
            continue
        left_description = ' '.join(parts[:-1])
        left, right = ETYM_TOKEN.findall(left_description), ETYM_TOKEN.findall(parts[-1])
        for token in reversed(right):
            end = key(token)
            if end not in known or not word.endswith(end) or len(end) == len(word):
                continue
            prefix = word[:-len(end)]
            for token in reversed(left):
                begin = key(token)
                if begin not in known:
                    continue
                variants = spellings.get(canonical(begin), {begin}) | {begin}
                if begin.endswith('en') and re.search(r'\bVerbs?\b', left_description):
                    variants = variants | {begin[:-2]}
                elif begin.endswith('n') and re.search(r'\bVerbs?\b', left_description):
                    variants = variants | {begin[:-1]}
                if any(prefix == stem + glue for stem in variants for glue in ('', 's', 'es', 'n', 'en', 'e', 'er')):
                    yield canonical(begin), canonical(end)
                    break


def extract(path, words, canonical, spellings):
    known = set(words) | set(spellings)
    word_set = set(words)
    frequent = {canonical(word) for word in words[:20000]}
    frequent_components = {canonical(word) for word in words[:12000]}
    edges = defaultdict(set)
    mentions = defaultdict(set)
    plural_candidates = defaultdict(set)
    headwords = set()
    for word, entry in read_entries(path):
        term = canonical(word)
        headwords.add(word)
        attested = False
        for first, second in compounds(word, entry.get('etymology_texts', ()), known, canonical, spellings):
            if term not in known and (len(term) > 16 or not {first, second} <= frequent_components):
                continue
            add(edges, 'compound', term, first)
            add(edges, 'compound', term, second)
            attested = True
        if attested and entry['pos'] == 'noun':
            for form in entry.get('forms', ()):
                token = key(form['form'])
                if token in word_set and token != term and 'plural' in form.get('tags', ()):
                    plural_candidates[token].add(term)
        if word not in known or term != word:
            continue
        # Avoid granting a rare lower-case verb's relations to a different, common noun.
        if word in word_set and entry['pos'] != 'noun' and entry['word'][0].isupper():
            continue
        senses = entry['senses']
        primary = next((i for i, sense in enumerate(senses, 1) if usable(sense) and sense.get('glosses')), None)
        for name, kind in LINKAGE.items():
            for relation in entry.get(name, ()):
                target = key(relation.get('word', ''))
                if target not in known or not usable(relation) or relation.get('raw_tags'):
                    continue
                if str(relation.get('sense_index', '')).split(',')[0].strip() != str(primary):
                    continue
                add(edges, kind, term, canonical(target))
        if term in frequent:
            for gloss in senses[primary - 1].get('glosses', ()):
                for token in ETYM_TOKEN.findall(gloss):
                    target = canonical(key(token))
                    if target in frequent and target not in IGNORE and target != term:
                        mentions[term].add(target)
    # Common definition words provide context for too many unrelated entries.
    counts = defaultdict(int)
    for targets in mentions.values():
        for target in targets:
            counts[target] += 1
    edges['definition'] = {
        tuple(sorted((word, target))) for word, targets in mentions.items()
        for target in targets if counts[target] <= 150
    }
    plurals = {
        form: next(iter(lemmas)) for form, lemmas in sorted(plural_candidates.items())
        if len(lemmas) == 1 and form not in headwords and canonical(form) == form
    }
    relations = defaultdict(set)
    for kind, pairs in edges.items():
        for a, b in pairs:
            add(relations, kind, plurals.get(a, a), plurals.get(b, b))
    return {kind: sorted(pairs) for kind, pairs in sorted(relations.items())}, plurals


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('dump', type=Path)
    args = parser.parse_args()
    manifest = json.loads((ROOT / 'data/fasttext/manifest.json').read_text())
    words = manifest['words']
    aliases = {}
    spellings = {}
    for lemma, *ids in json.loads((DATA / 'forms.json').read_text())['groups']:
        spellings[lemma] = {words[i] for i in ids if words[i] not in INDEPENDENT_FORMS}
        aliases.update((word, lemma) for word in spellings[lemma])
    edges, plurals = extract(args.dump, words, lambda word: aliases.get(word, word), spellings)
    with args.dump.open('rb') as dump:
        digest = hashlib.file_digest(dump, 'sha256').hexdigest()
    payload = {'license': 'CC-BY-SA-4.0', 'source': SOURCE, 'sha256': digest,
               'independentForms': sorted(INDEPENDENT_FORMS), 'compoundPlurals': plurals, 'relations': edges}
    serialized = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode()
    (DATA / 'wiktionary.json').write_bytes(serialized)
    rules = json.loads((DATA / 'manifest-v3.json').read_text())
    rules['version'] = 'de-relations-v4'
    rules['files'].append({'file': 'wiktionary.json', 'bytes': len(serialized),
                           'sha256': hashlib.sha256(serialized).hexdigest()})
    for entry in rules['files']:
        blob = (DATA / entry['file']).read_bytes()
        entry.update(bytes=len(blob), sha256=hashlib.sha256(blob).hexdigest())
    (DATA / 'manifest-v4.json').write_text(json.dumps(rules, separators=(',', ':')) + '\n')
    print({kind: len(pairs) for kind, pairs in edges.items()} | {'compound plurals': len(plurals)})


if __name__ == '__main__':
    main()
