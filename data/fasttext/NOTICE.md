# German fastText vectors for Semantio

Source model: Meta / Facebook AI Research fastText **cc.de.300**, text vector export, trained on Common Crawl and Wikipedia.

- Model documentation and license: https://fasttext.cc/docs/en/crawl-vectors.html
- Source: https://dl.fbaipublicfiles.com/fasttext/vectors-crawl/cc.de.300.vec.gz
- License: Creative Commons Attribution-ShareAlike 3.0, https://creativecommons.org/licenses/by-sa/3.0/
- Authors: Edouard Grave, Piotr Bojanowski, Prakhar Gupta, Armand Joulin, Tomas Mikolov. *Learning Word Vectors for 157 Languages*, LREC 2018, https://arxiv.org/abs/1802.06893.

Modifications: select supported words from the first 600,000 source rows (source frequency order), normalize casing to lowercase using the first observed source spelling, subtract the mean and remove the three leading principal components fitted on the first 15,500 accepted entries, normalize and quantize the retained 300-dimensional vectors to signed int8 per row. No retraining, no manually assigned similarity values. Derivative vector data is distributed under CC BY-SA 3.0. See manifest.json for shard hashes, dimensions, vocabulary and processing version.

The text export supplies vectors for known words. This browser subset does not include the large binary model's subword matrices and therefore cannot synthesize vectors for unseen words. Selection metadata and the vocabulary also derive from OpenThesaurus and wordfreq; see ../OPENTHESAURUS-LICENSE.txt and ../WORDFREQ-NOTICE.md for their CC BY-SA 4.0 terms. These data licenses do not change the separate source-code license.

Die Ergänzungsvektoren in supplement-v5.i8 und ihre Kalibrierung beruhen auf denselben deutschen Meta-fastText-Vektoren (Text- und Binärfassung, CC BY-SA 3.0). Bearbeitungen umfassen Wortauswahl aus den im Projekt dokumentierten Wörterbuchdaten, Subword-Berechnung für fehlende Wörter, Zentrierung, Projektion und int8-Quantisierung. Siehe scripts/build-supplement.py.

## Vocabulary v8

The vectors in `vocabulary-v8.i8` and their calibration in `vocabulary-v8.json`
derive from the same Meta fastText text export under CC BY-SA 3.0. The builder
scans all two million source rows, retains observed vectors only and applies
the original centering, principal component removal, signed int8 quantization
and neighborhood calibration. The vocabulary selection uses OpenThesaurus and
German Wiktionary headwords, credited in ../relationships/NOTICE.md, under
CC BY-SA 4.0. See ../../scripts/build-vocabulary.py for the transformation.
