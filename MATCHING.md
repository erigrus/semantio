# Verbindungsstärke in Semantio

Seit dem 27.11.2026 verwenden neue und offene Runden `de-relations-v4`. Semantio verbindet die öffentlichen fastText-Vektoren mit deutschen Wörterbuchdaten. Das Matching läuft im Browser.

## Wie eine Verbindung entsteht

1. **Grundformen.** Anerkannte Beugungen teilen denselben Spielwert. Die Grundform liefert 80 % des Kontextsignals. Der beste Treffer aus bis zu drei häufigen Wortformvertretern liefert den Rest. Bei fehlendem Grundform-Vektor kann eine belegte Beugung die Grundform vertreten. „Heiß“ bleibt als Adjektiv vom Verb „heißen“ getrennt.
2. **Wörterbuchbelege.** Aus dem deutschen Wiktionary stammen belegte Kompositabestandteile, Oberbegriffe, Teil-Ganzes-Beziehungen, Gegensätze und Synonyme. Ein Kompositum wird über die beschriebene Zusammensetzung und die Schreibweise geprüft. Seine Bestandteile werden jeweils mit dem Kompositum verbunden. „Klangkörper“ etwa hat eine Beziehung sowohl zu „Klang“ als auch zu „Körper“. Die beiden Bestandteile erhalten dadurch keine Kante untereinander. Einfache Buchstabenübereinstimmungen wie bei „Eis“ und „Eisen“ reichen nicht.
3. **Kontext.** Lokale Nachbarschaftsdichte bestimmt die Schwelle für den Kontextwert. Bei geringer Nähe zwischen den Grundformen wird der Beitrag der Wortformen begrenzt. Eine passende Erwähnung in einer häufigen Wörterbuchbedeutung kann ein vorhandenes Kontextsignal leicht verstärken.
4. **Weitere lexikalische Quellen.** Einträge aus OpenThesaurus und DErivCELEX benötigen Vektorstützung. Semantios redaktionelle Beziehungen ergänzen unter anderem Verwendungszwecke, Maßeinheiten und Zutaten. Die stärkste gestützte Beziehung bestimmt den angezeigten Wert und die Erklärung.

„Spielen“ und „Spielplatz“ erreichen 74 % über einen Wiktionary-Beleg. „Klang“ und „Körper“ erreichen im aktuellen Modell 44,7 % und bleiben im Spiel getrennt. Der angezeigte Wert ist eine Spielwertung. Die interne Methode `cosine()` gibt den Rohkosinus aus.

## Rätsel und Spielstände

Im Normalmodus verbindet das Spiel ab 50,0 %, im Hardmode neuer Runden ab 60,0 %. Die Datumsfolge bleibt stabil. `node scripts/build-puzzle-routes.mjs` überprüft Lösungswege für die 2.048 Tagespaare und die 28 Archiv- und Übungspaare und erzeugt `data/daily/routes-v4.js`. Alle angezeigten Lösungen halten die jeweilige Schwelle und das Versuchslimit ein.

Gespeicherte Wörter offener Runden werden nach dem aktuellen Matching verbunden. Abgeschlossene Runden behalten ihre frühere Bewertung und den dazu passenden Lösungsweg.

## Quellen und Grenzen

Die Vektoren liefern Kontext ohne einen konkreten Beispielsatz. Wörterbuchbelege machen viele klare Beziehungen sichtbar. Bei Mehrdeutigkeiten und selteneren Bedeutungen bleiben Lücken. Die Testpaare in `tests/fixtures/relationship-quality.json` und `tests/engine.test.js` sind gezielte Regressionstests.

Quellen, Lizenzen und Reproduktionsschritte stehen in den [Datennachweisen](data/relationships/NOTICE.md).

## Ergänzung vom 28.11.2026

Neue und offene Runden nutzen de-relations-v5. Beim Datenbau erhalten fehlende Wörter aus den akzeptierten Komposita und direkten Beziehungen zuerst ihren belegten fastText-Vektor aus dem vollständigen deutschen Export. Für übrige Wörter liefert das Binärmodell einen Vektor aus Zeichenfolgen. Alle Ergänzungen verwenden dieselbe Zentrierung, Hauptkomponentenbereinigung, Quantisierung und lokale Kalibrierung wie das Basismodell.

Bei ergänzten Wörtern kann ein belegter Wortbestandteil den Kontextwert stützen, wenn auch das ganze Wort zum Gegenbegriff passt. Diese Stützung ist auf sieben Prozentpunkte und auf den Normalmodus begrenzt. Eine fehlende Bewertungsgrundlage wird separat angezeigt. Abgeschlossene Runden verwenden ihre gespeicherte Regelversion.

Der Ergänzungsbau benötigt Python und NumPy. Nach dem Bau der Basisdaten:

```sh
python scripts/build-supplement.py cc.de.300.vec.gz cc.de.300.bin
```

Der externe Vergleich mit menschlichen Bewertungen lässt sich mit dem deutschen WordSim-Datensatz aus https://github.com/nmrksic/eval-multilingual-simlex wiederholen:

```sh
node scripts/evaluate-relatedness.mjs evaluation/ws-353/wordsim353-german.txt
```

## Ergänzung vom 30.11.2026

`de-relations-v6` nutzt bis zu zwei belegte Definitionen pro Wort. Markante Begriffe aus einer Definition liefern ein zusätzliches Signal, wenn auch die Vektoren die Verbindung stützen. Definitionen mit mehreren gemeinsamen Begriffen können ebenfalls eine Kante begründen. Gemeinsame Fachgebiete erleichtern die Erkennung schwächerer Kontextbezüge. Die Programmregeln gelten für alle erfassten Wörter.

Die Schwellen bleiben bei 50 % im Normalmodus und 60 % im Hardmode. Bereits gültige Verbindungen behalten ihre Stärke. Fertige Runden behalten ihre Matching-Version. Die bereits veröffentlichten Referenzwerte für 10.000 Punkte bleiben für Wertung 2 erhalten.

Im deutschen WordSim-353-Vergleich mit 337 abgedeckten Paaren steigt die Zahl der Verbindungen mit einer menschlichen Bewertung ab 5/10 von 112 auf 119. Unterhalb dieser Bewertung bleibt es bei 14 Kanten. Eine pauschale Schwelle von 30 % im früheren Matching ergibt 46 solcher Kanten.
