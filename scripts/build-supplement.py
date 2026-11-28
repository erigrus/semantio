import gzip
import json
from pathlib import Path
import numpy as np

import argparse
import hashlib
import mmap
import struct

parser = argparse.ArgumentParser(description="Build vectors for accepted dictionary words missing from the base model")
parser.add_argument("text_model", type=Path)
parser.add_argument("binary_model", type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
output = root / "data/fasttext"
def load(path):
    return json.loads(path.read_text())
manifest=load(root/'data/fasttext/manifest.json')
index={w:i for i,w in enumerate(manifest['words'])}
language=root/'data/relationships'
lemmas={i:lemma for lemma,*indices in load(language/'forms.json')['groups'] for i in indices}
old=load(root/'data/lexicon.json')
base={word for source in ('synonyms','associations') for group in old[source] for word in group}
reference=[]
seen=set()
for i,w in enumerate(manifest['words']):
    lemma=lemmas.get(i,w)
    if lemma in seen or (w not in base and lemma not in base):
        continue
    seen.add(lemma)
    reference.append(index.get(lemma,i))
    if len(reference)==12000:
        break
vectors=np.concatenate([np.fromfile(root/'data/fasttext'/s['file'],dtype=np.int8).reshape(-1,300) for s in manifest['shards']])
ref=vectors[reference].astype(np.float32)
ref/=np.linalg.norm(ref,axis=1,keepdims=True)
wiki = load(language / "wiktionary.json")
aliases = {g[0] for g in load(language / "forms.json")["groups"]}
known = set(index) | aliases
accepted = set(w for edge in wiki["relations"]["compound"] for w in edge)
for groups in load(language / "direct.json").values():
    for term, neighbors in groups:
        accepted.update([term, *neighbors])
missing = {wiki["compoundPlurals"].get(word, word) for word in accepted} - known
fit_words = set(manifest["words"][:manifest["referenceWords"]])
fit_rows = {}
fit_spellings = {}
raw={}
with gzip.open(args.text_model,'rb') as file:
    next(file)
    for line in file:
        form,_,values=line.partition(b' ')
        word=form.decode().lower()
        if word in fit_words and word not in fit_rows:
            fit_spellings[word] = form.decode()
            fit_rows[word] = np.fromstring(values, sep=" ", dtype=np.float32)
        if word in missing and word not in raw:
            raw[word]=np.fromstring(values,sep=' ',dtype=np.float32)
observed = len(raw)
def bucket_id(ngram, buckets):
    # fastText uses FNV-1a with signed UTF-8 bytes for model compatibility.
    h = 2166136261
    for byte in ngram.encode():
        h = ((h ^ (byte if byte < 128 else byte - 256)) * 16777619) & 0xffffffff
    return h % buckets

with args.binary_model.open("rb") as stream, mmap.mmap(stream.fileno(), 0, access=mmap.ACCESS_READ) as binary:
    header = struct.unpack_from("<14id", binary)
    magic, version, dimensions = header[:3]
    buckets, minn, maxn = header[10:13]
    size, nwords, nlabels, _, pruned = struct.unpack_from("<iiiqq", binary, 64)
    if (magic, version, dimensions, nlabels, pruned) != (793712314, 12, 300, 0, -1):
        raise ValueError("Expected unquantized cc.de.300.bin")
    offset = 92
    validation_word = next(iter(fit_spellings.values()))
    validation_id = None
    for idx in range(size):
        end = binary.find(b"\0", offset)
        if end < offset:
            raise ValueError("Truncated fastText dictionary")
        if binary[offset:end] == validation_word.encode():
            validation_id = idx
        offset = end + 10  # NUL, int64 count, int8 type
    quantized_flag, rows, columns = struct.unpack_from("<?qq", binary, offset)
    if quantized_flag or (rows, columns) != (nwords + buckets, dimensions):
        raise ValueError("Unsupported fastText input matrix")
    matrix = np.ndarray((rows, columns), dtype="<f4", buffer=binary, offset=offset+17)
    def word_vector(form, word_id=None):
        padded = "<" + form + ">"
        ids = [] if word_id is None else [word_id]
        for start in range(len(padded)):
            for length in range(minn, min(maxn, len(padded)-start)+1):
                ids.append(nwords + bucket_id(padded[start:start+length], buckets))
        return matrix[ids].mean(axis=0) if ids else None
    if validation_id is None:
        raise ValueError("Reference word missing from binary model")
    check = word_vector(validation_word, validation_id)
    expected = fit_rows[validation_word.lower()]
    if np.dot(check, expected)/(np.linalg.norm(check)*np.linalg.norm(expected)) < .999:
        raise ValueError("Binary and text model do not agree")
    for word in sorted(missing - raw.keys()):
        vector = word_vector(word.capitalize())
        if vector is not None and np.linalg.norm(vector) > 0:
            raw[word] = vector
    del matrix
reference_vectors = np.array([fit_rows[w] for w in manifest["words"][:manifest["referenceWords"]]], dtype=np.float64)
mean = reference_vectors.mean(axis=0)
centered = reference_vectors - mean
_, axes = np.linalg.eigh(centered.T @ centered)
axes = axes[:, -manifest["removedComponents"]:]
v = np.array(list(raw.values()), dtype=np.float64) - mean
v -= (v @ axes) @ axes.T
quantized=np.rint(127*v/np.abs(v).max(axis=1,keepdims=True)).astype(np.int8)
restored=quantized.astype(np.float32)
restored/=np.linalg.norm(restored,axis=1,keepdims=True)
cutoffs=[]
for start in range(0,len(restored),256):
    scores=restored[start:start+256]@ref.T
    cutoffs.extend(np.clip(np.partition(scores,-120,axis=1)[:,-120],.22,.30).round(6).tolist())
def asset(name, content):
    (output / name).write_bytes(content)
    return {"file": name, "bytes": len(content), "sha256": hashlib.sha256(content).hexdigest()}

metadata = json.dumps({"words": list(raw), "cutoffs": [round(x, 6) for x in cutoffs]}, ensure_ascii=False, separators=(",", ":")).encode()
assets = {"count": len(raw), "observed": observed,
          "metadata": asset("supplement-v5.json", metadata),
          "vectors": asset("supplement-v5.i8", quantized.tobytes())}
(output / "supplement-v5.js").write_text("export const SUPPLEMENT = " + json.dumps(assets, indent=2) + ";\n")
print(assets)
