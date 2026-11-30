"""Build definition evidence from a German Wiktionary Kaikki JSONL gzip."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
import math
from pathlib import Path
import re
import runpy

ROOT = Path(__file__).resolve().parents[1]
RELATIONS = ROOT / 'data/relationships'
VECTORS = ROOT / 'data/fasttext'
WIKI = runpy.run_path(str(ROOT / 'scripts/build-wiktionary-relations.py'))
TOKEN = re.compile(r'[a-zA-ZäöüÄÖÜßẞ]{3,24}')
# Alternate labels for subject headings used in German Wiktionary.
TOPICS = {
    'edv': 'computing', 'informatik': 'computing', 'informationstechnik': 'computing',
    'internet': 'computing', 'netzwerktechnik': 'computing', 'hardware': 'computing',
    'software': 'computing', 'computertechnik': 'computing',
    'medizin': 'medicine', 'tiermedizin': 'veterinary',
    'physik': 'physics', 'chemie': 'chemistry', 'biologie': 'biology',
    'musik': 'music', 'sprachwissenschaft': 'linguistics', 'astronomie': 'astronomy',
}
STOP = WIKI['IGNORE'] | set('allem aller anderes außerdem ausgehend bereits bestehen deren dieser dieses '
    'einem einen einer eines einmal einige entweder erfolgen erst fest ganz gegen gerade große groß hatten '
    'hierbei hierzu jedoch jene klein kurz lang lassen letzte liegen manche man meisten neu nutzen oben oder '
    'regelmäßig relativ sollen somit statt zudem zum zur zwar wesentlich können kann allein art bereich ding '
    'form mehrere hinaus häufig ursprünglich üblich beliebig besonders bestimmen divers weiterer selten zusammen'.split())


def load(path):
    return json.loads(path.read_text())


def read_definitions(dump, known, canonical):
    definitions = defaultdict(list)
    plurals = defaultdict(set)
    nouns = set()
    for word, entry in WIKI['read_entries'](dump):
        if word not in known or canonical(word) != word:
            continue
        if entry['pos'] == 'noun':
            nouns.add(word)
            for form in entry.get('forms', ()):
                token = WIKI['key'](form['form'])
                if token in known and token != word and 'plural' in form.get('tags', ()):
                    plurals[token].add(word)
        for sense in entry['senses']:
            if len(definitions[word]) == 2:
                break
            if not WIKI['usable'](sense) or 'colloquial' in sense.get('tags', ()):
                continue
            tokens = list(dict.fromkeys(WIKI['key'](token) for gloss in sense.get('glosses', ())
                                        for token in TOKEN.findall(gloss)))
            if tokens:
                topics = {TOPICS.get(tag.lower(), tag.lower()) for tag in sense.get('topics', ())}
                topics.update(TOPICS[tag.lower()] for tag in sense.get('raw_tags', ()) if tag.lower() in TOPICS)
                definitions[word].append((tokens, sorted(topics)))
    unique_plurals = {word: next(iter(lemmas)) for word, lemmas in plurals.items()
                      if len(lemmas) == 1 and not definitions.get(word) and canonical(word) == word}
    return definitions, unique_plurals, nouns


def add_components(term, components, nouns, stop, canonical):
    if term in components or len(term) < 8:
        return components.get(term, ())
    # For definition tokens only, accept a whole-token split into two attested nouns.
    # Inferred components can enrich a definition but never count as explicit mentions.
    candidates = []
    for offset in range(3, len(term) - 3):
        head = term[offset:]
        if head not in nouns or head in stop:
            continue
        modifier = term[:offset]
        for stem in (modifier, modifier.removesuffix('s'), modifier.removesuffix('en'), modifier.removesuffix('n')):
            prefix = canonical(stem)
            if prefix in nouns and prefix not in stop and prefix != head:
                candidates.append((min(len(prefix), len(head)), prefix, head))
    components[term] = list(max(candidates)[1:]) if candidates else []
    return components[term]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('dump', type=Path)
    args = parser.parse_args()
    words = load(VECTORS / 'manifest.json')['words']
    wiki = load(RELATIONS / 'wiktionary.json')
    alias = {words[i]: lemma for lemma, *ids in load(RELATIONS / 'forms.json')['groups'] for i in ids}
    alias.update(wiki['compoundPlurals'])
    for word in wiki['independentForms']:
        alias.pop(word, None)

    def canonical(word):
        return alias.get(word, word)

    known = set(words) | set(load(VECTORS / 'supplement-v5.json')['words']) | set(alias.values())
    stop = STOP | {canonical(word) for word in words[:120]}
    definitions, plurals, nouns = read_definitions(args.dump, known, canonical)
    components = defaultdict(list)
    for a, b in wiki['relations']['compound']:
        part, whole = sorted((a, b), key=len)
        components[whole].append(part)

    profiles = {}
    counts = Counter()
    for word, senses in definitions.items():
        entries = []
        for terms, topics in senses:
            explicit = {}
            related = {}
            for token in terms:
                term = plurals.get(token, canonical(token))
                if term in known and term not in stop and term != word:
                    explicit[term] = None
                for part in add_components(term, components, nouns, stop, canonical):
                    if part in known and part not in stop and part != word:
                        related[part] = None
            counts.update(explicit.keys() | related.keys())
            entries.append((explicit, related, topics))
        if entries:
            profiles[word] = entries

    vocab = sorted(word for word, count in counts.items() if count <= 1500)
    index = {word: i for i, word in enumerate(vocab)}
    entries = {}
    for word, senses in sorted(profiles.items()):
        records = []
        for explicit, related, topics in senses:
            direct = [index[word] for word in explicit if word in index]
            terms = [*direct, *(index[word] for word in related if word in index and word not in explicit)][:14]
            if terms:
                records.append([terms, min(len(direct), len(terms)), topics])
            else:
                records.append([[], 0, topics])
        if any(terms for terms, _, _ in records):
            entries[word] = records
    with args.dump.open('rb') as dump:
        source_sha = hashlib.file_digest(dump, 'sha256').hexdigest()
    payload = {
        'license': 'CC-BY-SA-4.0', 'source': WIKI['SOURCE'], 'sourceSha256': source_sha,
        'tokens': vocab, 'weights': [round(math.log1p(200 / counts[word]) + .2, 4) for word in vocab],
        'entries': entries,
    }
    blob = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode()
    (RELATIONS / 'definitions.json').write_bytes(blob)
    manifest = load(RELATIONS / 'manifest-v4.json')
    manifest['version'] = 'de-relations-v6'
    manifest['files'].append({'file': 'definitions.json', 'bytes': len(blob), 'sha256': hashlib.sha256(blob).hexdigest()})
    (RELATIONS / 'manifest-v6.json').write_text(json.dumps(manifest, separators=(',', ':')) + '\n')
    print(f'Built profiles for {len(entries):,} words from {len(vocab):,} definition tokens.')


if __name__ == '__main__':
    main()
