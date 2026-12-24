# Semantio

Deutsches Wortverbindungsspiel, inspiriert von [Linxicon](https://linxicon.com). Spielen: **https://erigrus.github.io/semantio/**. Eigenständige Implementierung; keine Verbindung zu Linxicon oder Kontexto.

Verbinde zwei vorgegebene Wörter durch verwandte Begriffe. Jeder neue Begriff wird mit allen vorhandenen Wörtern verglichen. Gewinne mit einer durchgehenden Verbindung, bevor 50 Wörter auf dem Brett liegen.

- Tagesrätsel, zufällige Übungsrätsel, Datumswahl für vergangene Rätsel.
- Ziehbares SVG-Wortnetz, Beziehungen per Klick oder Tastatur, exakte Nähe mit einer Nachkommastelle.
- Hinweise von Anfang an im Tagesrätsel, Gewinn/Verlust, Ergebnis teilen, dunkler Modus.
- Fortschritt, Einstellungen und Statistik lokal im Browser; kein Konto, keine API-Schlüssel.

## Lebendiges Wortnetz

Wortkarten hängen an gedämpften Federn und stoßen einander ab. Neue Wörter poppen hinein und geben dem Netz einen Impuls. Beim Ziehen und Loslassen reagieren verbundene Karten; weiche Bézier-Kanten schwingen nach. Kartenabstände, ein Kreuzungsplaner und gebogene Wege um Wörter reduzieren Überlagerungen. In dichten, nicht planaren Netzen sind Kreuzungen weiterhin möglich.

Das Netz wächst mit der Wortzahl, lässt sich mobil über den Hintergrund scrollen und pausiert außerhalb des sichtbaren Bereichs sowie in inaktiven Tabs. „Bewegung reduzieren“ im Betriebssystem schaltet die Animationen ab und ordnet die Wörter direkt an. Darstellung und Physik liegen getrennt in `word-graph.js` und `graph-physics.js`; die Bedeutungsbewertung bleibt unverändert.

## Bedeutungsmodell

Wortabgleich v9 kombiniert fastText und deutsche Wörterbuchbelege mit [ConceptNet Numberbatch 19.08](https://github.com/commonsense/conceptnet-numberbatch). Das Modell ergänzt 109.968 deutsche Begriffe mit Wissen über typische Zusammenhänge. Die vier Bit pro Koordinate halten den zusätzlichen Download bei 17,9 MB. Alle Vergleiche laufen im Browser. [Messwerte und Grenzen](MATCHING.md)

[Kontexto nennt `cc.de.300.bin`](https://kontexto.de/blog/wie-funktioniert-fasttext/) von Meta fastText als Grundlage. Semantio verwendet den dazu veröffentlichten **`cc.de.300.vec.gz`-Export**: 300-dimensionale deutsche Vektoren, trainiert auf Common Crawl und Wikipedia. [Offizielle Modellbeschreibung und Download](https://fasttext.cc/docs/en/crawl-vectors.html).

Die alte Bewertung mit festen Synonym- und Themenpunkten (86 % / 64 % / 0 %) wurde vollständig ersetzt:

1. Die ersten 600.000 Modellzeilen werden mit einer Wortliste aus OpenThesaurus und den 50.000 häufigsten deutschen wordfreq-Einträgen abgeglichen. Häufige gebeugte Formen und Komposita sind dadurch ebenfalls enthalten.
2. Bei mehreren Schreibweisen gewinnt die zuerst beobachtete, häufigste Originalschreibung. Eingaben werden ohne Beachtung der Groß-/Kleinschreibung verglichen.
3. **All-but-the-Top:** Mittelwert und drei Hauptkomponenten werden auf den ersten 15.500 akzeptierten Wörtern berechnet und von allen Vektoren entfernt. [Kontexto beschreibt dieselbe Art der Bereinigung](https://kontexto.de/blog/all-but-the-top-vektoren-entzerren/).
4. 80.751 Vektoren mit je 300 Dimensionen werden pro Zeile zu int8 quantisiert. Der Browser lädt 20 versionierte, SHA-256-geprüfte Datenblöcke (zusammen etwa 24 MB) und berechnet Kosinus-Ähnlichkeiten als ein Signal der Bewertung. Hinzu kommen Sprachdaten für Wortformen, Wortfamilien, Synonyme, direkte Begriffsbeziehungen und Kontextkalibrierung. Das aus dem deutschen Wiktionary abgeleitete Beziehungsnetz ergänzt rund 4,4 MB vor HTTP-Kompression. Er benötigt weder das große Gesamtmodell noch einen Server für Eingaben.

**Gleiche öffentliche Modellbasis bedeutet keine identischen Kontexto-Ränge.** Wortauswahl, Referenzmenge, Schreibweisen und Komprimierung sind eigene Entscheidungen. Die proprietären Rätsel-/Rangtabellen von Kontexto werden nicht verwendet. Der Text-Export enthält keine Subword-Matrizen für neue, unbekannte Wörter; fehlende Wörter werden ausdrücklich gemeldet.

### Erweiterter Wortschatz

Version 8 ergänzt 58.133 Stichwörter mit eigenen Vektoren aus dem vollständigen deutschen fastText-Export. Dazu gehören „Krankenhausaufenthalt“, „Notfallversorgung“, „Wasserpumpe“ und „Frühstücksbuffet“. 276.255 weitere Beugungsformen aus dem deutschen Wiktionary zählen wie ihre Grundform. Insgesamt erkennt das Spiel 437.751 verschiedene Eingaben mit 146.531 unterschiedlichen Grundformen. Die Erweiterung ändert keine bereits vergebenen Wort-IDs.

### Verbesserte Verbindungen

Seit 17.11.2026 verwendet Semantio eine kombinierte **Verbindungsstärke von 0–100 %**. Sie ist kein reiner Kosinuswert und keine Wahrscheinlichkeit. Ab **49,95 % (angezeigt als 50,0 %)** entsteht eine Verbindung.

- Erkannte Einzahl, Mehrzahl und Beugungen teilen ihre Grundform und bis zu drei häufige Vektorvertreter. Gleiche Grundformen zählen bei neuen Eingaben nur einmal und verbrauchen keinen zusätzlichen Versuch.
- Grundformen erhalten das meiste Gewicht für das Kontextsignal. Das deutsche Wiktionary liefert belegte Kompositabestandteile, Oberbegriffe und weitere Wörterbuchbeziehungen.
- OpenThesaurus, DErivCELEX und redaktionelle Beziehungen ergänzen das Vektormodell. Der Seitenbereich erklärt die jeweils stärkste Beziehung.
- Die stärksten Verbindungen und ein maximales Spannwald-Gerüst bleiben sichtbar. Dadurch trennt die visuelle Ausdünnung keine tatsächlich verbundenen Teile des Netzes.

Die [Matching-Dokumentation](MATCHING.md) beschreibt die Bewertung und ihre Grenzen.

### Tagesrätsel und Archiv

Der Katalog enthält **8.192 verschiedene Wortpaare**. Der Spieltag richtet sich nach dem lokalen Datum. Die ursprünglichen 2.048 Paare ab dem 21.11.2026 behalten ihre Reihenfolge. Danach folgen 6.144 neue Paare. Die Startwörter haben weniger als 10 % Verbindungsstärke. Jedes Rätsel ist im Normalmodus und im Hardmode lösbar.

Über die Einstellungen sind 2.192 zusätzliche Archivtage vom 01.01.2020 bis zum 31.12.2025 sofort spielbar. Diese Tage verwenden das Ende des erweiterten Katalogs. Vom 01.01. bis zum 20.11.2026 gilt weiter die alte Folge aus 28 Übungspaaren. Nach dem Abschluss einer Tagesrunde führt „Ungespieltes Archivrätsel öffnen“ zu einem noch nicht begonnenen Rätsel im selben Modus. Dabei werden die wiederkehrenden Übungspaare übersprungen.

Die früheren Daten bleiben getrennt in `catalog-v1.js`, `routes-v4.js` und den historischen Hardmode-Dateien. `node scripts/extend-daily-puzzles.mjs` baut die zusätzlichen Paare deterministisch aus `data/associations.txt` und `data/daily/nouns.txt`. Der Generator schließt vertauschte Duplikate, Wiederholungen eines Start- oder Zielworts innerhalb der letzten sieben Tage und Abkürzungen auf dem vorgegebenen Weg aus. Die zusätzlichen Wege lassen sich bereits unter den Referenzregeln v5 im Hardmode spielen. `npm test` prüft beide Modi und die Punkte aller Referenzwege.

### Punktewertung

Punkteformel v4 gibt dem kürzesten Weg mehr Gewicht. Gegenüber dem Referenzweg mit 10.000 Punkten zählt jedes eingesparte Zwischenwort 150 Punkte und jeder eingesparte Versuch 25 Punkte. Für zusätzliche Wörter und Versuche werden dieselben Beträge abgezogen. Ein Zwischenwort entspricht sechs Versuchen. Die durchschnittliche Verbindungsstärke des Lösungswegs entscheidet bei gleicher Effizienz und kann höchstens 24 Punkte Unterschied ausmachen. Ungelöste Runden erhalten 0 Punkte.

Neue und offene Runden mit Referenzwertung verwenden v4. Bereits verbuchte Ergebnisse mit v3 behalten die alten Gewichte von 120 und 60 Punkten sowie den bisherigen Wortabgleich. Für frühe Archivtage ohne Referenzwertung gilt weiter v1. Beim Teilen eines Siegs erscheint die mittlere Stärke des gewerteten Wegs mit einer Nachkommastelle, auch wenn der Weg selbst ausgeblendet ist. Für einen fairen Vergleich sollten Rätsel, Modus, Hinweisstatus und beide Versionsnummern übereinstimmen.

## Spielstände und Umbenennung

Das Spiel heißt seit 17.11.2026 **Semantio**. Runden und Statistiken verwenden `semantio:fasttext-de-abtt3-v1:*`; Einstellungen liegen unter `semantio:settings`. Beim nächsten Aufruf werden bisherige `linxikon:*`-Einträge automatisch kopiert. Bereits vorhandene neuere Semantio-Spielstände werden dabei nicht überschrieben. Die ursprünglichen Einträge bleiben erhalten; bei gesperrtem oder vollem Speicher können sie weiterhin gelesen werden.

Ältere Spielstände aus der Zeit vor dem fastText-Modell werden weiterhin getrennt behandelt. Die Tagesauswahl nutzt die lokale Gerätezeitzone; Fortschritt synchronisiert sich nicht zwischen Geräten. Die Migration funktioniert für beide GitHub-Pages-Pfade auf demselben Ursprung `erigrus.github.io`.

## Entwicklung

Node.js 22 oder neuer, keine npm-Abhängigkeiten nötig:

```sh
npm test
npm run build
```

`dist/` enthält die statische Website mit relativen Asset-Pfaden für den Repository-Pfad `/semantio/`.

### Automatische Aktualisierung

Jeder Build erzeugt eine kleine `version.json` und versieht die lokalen JavaScript- und CSS-Links mit derselben Build-Nummer. Die großen Modelldateien behalten ihre prüfsummenbasierten URLs. Zum lokalen Testen `dist/` über HTTP bereitstellen.

Sichtbare Tabs prüfen beim Öffnen, bei der Rückkehr zur Seite, nach Wiederherstellung der Verbindung und alle 60 Sekunden auf eine neue Version. Erst wenn auch die neue Startseite verfügbar ist, lädt der Tab neu. Rätsel, Schwierigkeitsgrad und angefangene Eingabe werden für diesen Wechsel im Sitzungsspeicher aufbewahrt. Wenn kein sicherer Speicher für laufende Eingaben verfügbar ist, wartet das Update. Tabs, die vor Einführung der Prüfung geöffnet wurden, benötigen einmalig einen manuellen Seitenaufruf.

### Vektordaten reproduzieren

Nur der Datenbau braucht Python, numpy und wordfreq 3.1.1. Diese Werkzeuge werden nicht an Browser ausgeliefert.

```sh
python3 -m venv /tmp/semantio-build
/tmp/semantio-build/bin/pip install numpy wordfreq==3.1.1
curl -L https://dl.fbaipublicfiles.com/fasttext/vectors-crawl/cc.de.300.vec.gz -o /tmp/cc.de.300.vec.gz
OPENBLAS_NUM_THREADS=4 /tmp/semantio-build/bin/python scripts/build-embeddings.py /tmp/cc.de.300.vec.gz --cache /tmp/selected.npz
npm test
npm run build
```

Der Builder des Basismodells verarbeitet nur die ersten 600.000 Zeilen und speichert einen nach dem Wortfilter versionierten Extraktionscache. `manifest.json` dokumentiert Quellmodell, Transformation, Wortauswahl, Prüfsummen und Routingpfade. `data/lexicon.json` und `data/associations.txt` dienen nur der historischen Wortauswahl, **nicht** der Ähnlichkeitsbewertung. Mit `scripts/build-data.py` lässt sich der ursprüngliche OpenThesaurus-Filter erneut erzeugen.

### Wortschatz v8 reproduzieren

Für die Erweiterung genügen die eingecheckten Basisdaten, Python ab 3.11 und NumPy. Der Datenbau prüft die SHA-256-Werte der Eingabedateien. Die Kaikki-Adresse liefert einen wechselnden Export. Für identische Ergebnisse ist der in `scripts/build-vocabulary.py` bezeichnete Stand nötig.

```sh
curl -fL https://kaikki.org/dewiktionary/raw-wiktextract-data.jsonl.gz -o /tmp/wikt-de.gz
curl -fL https://dl.fbaipublicfiles.com/fasttext/vectors-crawl/cc.de.300.vec.gz -o /tmp/cc.de.300.vec.gz
python scripts/build-vocabulary.py /tmp/cc.de.300.vec.gz /tmp/wikt-de.gz
```

Danach [Numberbatch neu bauen](data/numberbatch/NOTICE.md), `npm test` und `npm run build` ausführen. Die fertigen Wortlisten und Vektoren werden mit der Website ausgeliefert. Zum Entpacken der Wortformen braucht der Browser die seit 2023 breit verfügbare Compression Streams API.

## GitHub Pages

[Settings → Pages](https://github.com/erigrus/semantio/settings/pages) → Source: **GitHub Actions**. `.github/workflows/pages.yml` prüft, baut und veröffentlicht jeden Push auf `main`. Die Workflow-Ausgabe bestätigt die tatsächliche Veröffentlichung. Der Build erzeugt kanonische Seitenadresse und Repository-Links aus `GITHUB_REPOSITORY`. Lokal wird `erigrus/semantio` verwendet.

Produkt, Repository und Pages-Adresse heißen seit 17.11.2026 Semantio. Die neue Adresse ist **https://erigrus.github.io/semantio/**. Alte GitHub-Pages-Adressen werden durch eine Repository-Umbenennung nicht automatisch weitergeleitet.

### Sprachdaten reproduzieren

Nach dem Vektorbau (mit dem Cache `/tmp/selected.npz` aus dem Beispiel oben):

```sh
curl -L https://raw.githubusercontent.com/michmech/lemmatization-lists/master/lemmatization-de.txt -o /tmp/lemmatization-de.txt
curl -L https://www.ims.uni-stuttgart.de/documents/ressourcen/lexika/derivbase/derivcelex-v2.txt -o /tmp/derivcelex-v2.txt
OPENBLAS_NUM_THREADS=4 /tmp/semantio-build/bin/python scripts/build-relationships.py --lemmas /tmp/lemmatization-de.txt --families /tmp/derivcelex-v2.txt --source-forms /tmp/selected.npz
npm test
npm run build
```

## Quellen und Lizenzen

- Spielidee: [Linxicon / Trainwreck Labs](https://linxicon.com). Programmcode und Gestaltung wurden unabhängig implementiert. Bestehende Code-Lizenz: `LICENSE`.
- ConceptNet Numberbatch 19.08 von Luminoso Technologies, Inc., bearbeitet unter **CC BY-SA 4.0**. [Quelle und Datenbau](data/numberbatch/NOTICE.md)
- Vektoren: Meta / fastText-Autoren, *Learning Word Vectors for 157 Languages*, Grave et al., LREC 2018. **CC BY-SA 3.0**, einschließlich der bearbeiteten Vektoren. Quelle, Veränderungen, vollständige Lizenz: `data/fasttext/NOTICE.md` und `LICENSE-CC-BY-SA-3.0.txt`.
- Wortfilter: [OpenThesaurus](https://www.openthesaurus.de), © Daniel Naber und Mitwirkende, Export 15.11.2026, bearbeitet, **CC BY-SA 4.0**. Siehe `data/OPENTHESAURUS-LICENSE.txt`.
- Ergänzende Wortauswahl: [wordfreq](https://github.com/rspeer/wordfreq) 3.1.1, © Robyn Speer und Mitwirkende. Häufigkeitsdaten **CC BY-SA 4.0**; Paketcode Apache 2.0. Attribution der zugrunde liegenden Korpora: `data/WORDFREQ-NOTICE.md` und `WORDFREQ-LICENSE.txt`.
- Zusätzliche Beziehungsdaten: deutsche Lemmaliste von Michal Boleslav Měchura (ODbL 1.0), DErivCELEX v2 / IMS Stuttgart (CC BY-SA 3.0), OpenThesaurus (CC BY-SA 4.0) und fastText-Kalibrierung (CC BY-SA 3.0). Siehe `data/relationships/NOTICE.md` und die jeweils getrennten Datenbanken.
- Schriften: DM Sans und McLaren (SIL Open Font License) über Google Fonts; Systemschrift als Fallback.
- Ursprüngliche REA-Untersuchung und Grenzen: `ANALYSIS.md`. Bericht zur Modellumstellung: `MODEL-UPDATE.md`.
