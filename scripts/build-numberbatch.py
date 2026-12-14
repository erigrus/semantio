"""Build Semantio's German ConceptNet Numberbatch 19.08 supplement."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

DATA = Path(__file__).resolve().parents[1] / 'data'
SOURCE_SHA256 = 'd6137c52374b43d5465dc2a38b610720110817d45376ec861457fe0d1f06b7f0'


def read(name):
    return json.loads((DATA / name).read_text(encoding='utf-8'))


def extract(path, vocabulary):
    with path.open('rb') as raw:
        if hashlib.file_digest(raw, 'sha256').hexdigest() != SOURCE_SHA256:
            raise ValueError('Expected numberbatch-19.08.txt.gz')
    words, rows = [], []
    with gzip.open(path) as source:
        next(source)
        # The pinned export is sorted by language.
        for line in source:
            if not line.startswith(b'/c/de/'):
                if words:
                    break
                continue
            label, values = line.split(b' ', 1)
            word = label[6:].decode()
            if word in vocabulary:
                words.append(word)
                rows.append(np.fromstring(values, dtype=np.float32, sep=' '))
    return words, np.stack(rows)


def normalize(rows):
    norms = np.linalg.norm(rows, axis=1, keepdims=True)
    if not np.all(np.isfinite(norms) & (norms > 0)):
        raise ValueError('Invalid vector')
    return rows / norms


def quantize(rows):
    # A shared orthogonal rotation spreads large components across axes
    # without changing cosines before rounding to four bits.
    rng = np.random.default_rng(42)
    rotation = np.linalg.qr(rng.normal(size=(300, 300)))[0].astype(np.float32)
    return np.clip(np.rint((normalize(rows) @ rotation) * 48), -7, 7).astype(np.int8)


def build(path):
    base = read('fasttext/manifest.json')['words']
    extra = read('fasttext/supplement-v5.json')['words'] + read('fasttext/vocabulary-v8.json')['words']
    forms = read('relationships/forms.json')['groups']
    independent = set(read('relationships/wiktionary.json')['independentForms'])
    lemmas = {i: lemma for lemma, *ids in forms for i in ids}
    vocabulary = set(base + extra) | set(lemmas.values())
    words, rows = extract(path, vocabulary)
    index = {word: i for i, word in enumerate(words)}
    quantized = quantize(rows)
    unit = normalize(quantized.astype(np.float32))
    reference = unit[[index[w] for w in base if w in index][:12000]]

    # Only canonical words are queried. Keep independent forms and aliases.
    concepts = set(extra) | independent | set(lemmas.values())
    concepts.update(w for i, w in enumerate(base) if i not in lemmas)
    kept = [i for i, word in enumerate(words) if word in concepts]
    density = np.empty(len(kept), dtype=np.uint8)
    for start in range(0, len(kept), 512):
        scores = unit[kept[start:start + 512]] @ reference.T
        local = np.partition(scores, -120, axis=1)[:, -120]
        density[start:start + len(local)] = np.rint(np.clip(local, 0, 1) * 255)

    names = '\n'.join(words[i] for i in kept).encode()
    unsigned = (quantized[kept] + 7).astype(np.uint8)
    packed = (unsigned[:, ::2] << 4) | unsigned[:, 1::2]
    blob = names + density.tobytes() + packed.tobytes()
    output = DATA / 'numberbatch'
    output.mkdir(exist_ok=True)
    (output / 'de-19.08.i4').write_bytes(blob)
    manifest = dict(count=len(kept), bytes=len(blob), sha256=hashlib.sha256(blob).hexdigest())
    (output / 'manifest.js').write_text('export const NUMBERBATCH = ' + json.dumps(manifest, indent=2) + ';\n')
    print(manifest)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    build(parser.parse_args().source)
