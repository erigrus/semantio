# German ConceptNet Numberbatch vectors

This data contains semantic vectors from [ConceptNet Numberbatch 19.08](https://github.com/commonsense/conceptnet-numberbatch)
by Luminoso Technologies, Inc. You may redistribute or modify this data under
[Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
The adapted vectors and local density values in `de-19.08.i4` use the same license.

Robyn Speer, Joshua Chin and Catherine Havasi (2017).
[ConceptNet 5.5: An Open Multilingual Graph of General Knowledge](https://arxiv.org/abs/1612.03975).
Proceedings of AAAI 2017.

## Rebuild

Use Python 3.11+ and NumPy (tested with Python 3.12 and NumPy 2.3.5).
Run from the repository root with the fastText vocabulary, v5 supplement, v8 vocabulary extension and
linguistic data in place. The source download is about 3.2 GB.

```sh
curl -fL https://conceptnet.s3.amazonaws.com/downloads/2019/numberbatch/numberbatch-19.08.txt.gz -o /tmp/numberbatch-19.08.txt.gz
python scripts/build-numberbatch.py /tmp/numberbatch-19.08.txt.gz
npm test
```

The builder verifies the source SHA-256, selects German terms in the game
vocabulary and stores only canonical terms and independent forms. Rows are
normalized, rotated by a shared orthogonal matrix (seed 42), scaled by 48,
rounded and clipped to −7 through 7. The local density is the cosine of
the 120th nearest vector among the first 12,000 covered base words, measured
after quantization. It is encoded as an unsigned byte scaled by 255.

For N rows the binary file contains newline-separated UTF-8 words without a
trailing newline, N density bytes, then N rows of 150 bytes each. A byte holds
two coordinates, high nibble first, with 7 added to each. The generated
manifest records the row count, byte length and SHA-256. Floating-point
implementations can produce slightly different rounding on other systems.
