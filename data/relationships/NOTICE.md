# German relationship resources for Semantio

These are separate linguistic databases consumed alongside the fastText vectors.
They are not a list of manually patched word pairs.

## forms.json — inflections and base forms

Source: German lemmatization list, Michal Boleslav Měchura and contributors,
https://github.com/michmech/lemmatization-lists
https://raw.githubusercontent.com/michmech/lemmatization-lists/master/lemmatization-de.txt

License: Open Database License 1.0 (ODbL), https://opendatacommons.org/licenses/odbl/1-0/.
The adapted database forms.json is offered under the same ODbL 1.0 license.
See LICENSE-ODbL-1.0.txt. Underlying source credits include Daniel Naber's Deutsches
Morphologie-Lexikon and the sources listed in the upstream README.

Changes: retain dictionary-attested forms covered by the shipped fastText vocabulary,
respect the original source spelling/capitalization, require compatible casing and
vector corroboration, resolve lemma chains, encode groups as vocabulary indices,
and preserve additional dictionary base forms when only an inflection has a vector.
The complete adapted database and transformation script are provided in this repository.

## families.json — derivational word families

Source: DErivCELEX v2, Institute for Natural Language Processing (IMS), University of
Stuttgart. Elnaz Shafaei, Diego Frassinelli, Gabriella Lapesa and Sebastian Padó (2017),
DErivCELEX: Development and Evaluation of a German Derivational Morphology Lexicon
based on CELEX.

https://www.ims.uni-stuttgart.de/forschung/ressourcen/lexika/derivbase/
https://www.ims.uni-stuttgart.de/documents/ressourcen/lexika/derivbase/derivcelex-v2.txt

License: CC BY-SA 3.0, https://creativecommons.org/licenses/by-sa/3.0/.
Changes: filter to supported lemmas and fold known inflections. Adaptation remains
CC BY-SA 3.0. Full license: ../fasttext/LICENSE-CC-BY-SA-3.0.txt.

## synonyms.json — dictionary synonym groups

Source: OpenThesaurus, © Daniel Naber and contributors, export 2026-11-15,
https://www.openthesaurus.de. License: CC BY-SA 4.0.
Changes: filter the already adapted vocabulary to supported concepts and fold
inflections. Adaptation remains CC BY-SA 4.0. See ../OPENTHESAURUS-LICENSE.txt.

## calibration.json — per-word local density

Derived from the shipped Meta fastText cc.de.300 vectors: local similarity cutoff
at the 120th neighbour among 12,000 frequent dictionary concepts, clipped to
0.22–0.30. CC BY-SA 3.0. Authors, source and full license: ../fasttext/NOTICE.md.

Build process: scripts/build-relationships.py. Resource hashes and vocabulary
identity are recorded in manifest.json. These database licenses are separate from
the source-code license.


## direct.json — direct lexical relations

This Semantio-authored list records examples of categories, units, uses and ingredients.
The active build includes its hash in manifest-v3.json. The list is covered by the
repository license at ../../LICENSE.

## wiktionary.json — German Wiktionary relations and definition mentions

Source: [German Wiktionary](https://de.wiktionary.org/), its contributors and entry
histories. Extracted by [Wiktextract / Kaikki](https://kaikki.org/dewiktionary/)
from the German Wiktionary extract published on 1 November 2026. The exact input
SHA-256 is recorded in wiktionary.json.

License: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
The adapted Wiktionary data in wiktionary.json is distributed under that license.
Wiktionary entry histories are available by opening the source lemma's page and
selecting Versionsgeschichte.

Changes: choose contemporary German dictionary entries, normalize terms, retain
selected primary-sense relations, require attested compound analyses and compatible
spelling, and retain selected single-word mentions from definitions. Definitions
and etymology text are omitted from the release.

To regenerate using Python 3.11 or later, download the German Wiktionary
`raw-wiktextract-data.jsonl.gz` from Kaikki and run
`python scripts/build-wiktionary-relations.py /path/to/raw-wiktextract-data.jsonl.gz`.
Then run `node scripts/build-puzzle-routes.mjs` and `npm test`.

## definitions.json — indexed terms from German Wiktionary definitions

The source and license match the Wiktionary material above. The adapted index
is distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
It keeps selected terms from up to two senses per word, weighting by frequency
in the definitions. Explicit mentions and inferred compound constituents are
stored separately. Index entries omit the original definition sentences.

Rebuild the index and its manifest with
`python scripts/build-definition-evidence.py /path/to/raw-wiktextract-data.jsonl.gz`.

## vocabulary-v8.bin — additional forms and lexical relationships

Derived from German Wiktionary by its contributors via
[Kaikki / Wiktextract](https://kaikki.org/dewiktionary/raw-wiktextract-data.jsonl.gz),
source SHA-256 `1d176ad7247c339481d9b2926b7105bd285820c8de21f927e4be4eb2ff4288f2`.
The German Wiktionary and OpenThesaurus headword selections, adapted forms
and relationships are distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
See the credits and entry history information above. Changes include filtering
by part of speech, sense and availability of a vector, lowercasing, excluding
ambiguous inflections and retaining links that touch a new headword. The binary
file is gzip-compressed UTF-8 JSON with aliases and relation pairs. The
complete transformation is in ../../scripts/build-vocabulary.py.
