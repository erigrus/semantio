# Verbindungsstärke in Semantio

## Wortabgleich v9 vom 21.12.2026

Neue und offene Runden nutzen `de-relations-v9`. Bereits abgeschlossene, verbuchte Runden behalten ihren Wortabgleich. Die Schwellen bleiben bei 50,0 % und 60,0 %.

* Fehlt im Numberbatch-Modell ein Wort mit „ß“, prüft Semantio die Variante mit „ss“. Beide Schreibweisen müssen in fastText einen Kosinus von mindestens 0,60 erreichen. Dieser Schritt betrifft ausschließlich die Suche nach dem ergänzenden Vektor. Er führt keine Grundformen zusammen.
* Bei einem knapp zu schwachen Modellwert prüft Semantio, ob beide Wörter zusammen einen belegten Begriff bilden. Beide Teile müssen im selben Wörterbuchsinn vorkommen und einzeln zum zusammengesetzten Wort passen. „Fußballtor“ stützt damit die Verbindung zwischen Fußball und Tor. „Klangkörper“ reicht für eine Verbindung von Klang und Körper nicht aus.

| Wortpaar | v8 | v9 |
| --- | ---: | ---: |
| Fußball und Tor | 25,4 % | 55,0 % |
| Fußball und Trikot | 46,1 % | 52,9 % |
| Fußball und Abseits | 24,5 % | 59,2 % |
| Trikot und Sportgerät | 52,4 % | 52,4 % |
| Straße und Verkehr | 47,0 % | 64,8 % |
| Bank und Schalter | 44,7 % | 56,0 % |

Auf den 341 auswertbaren deutschen WordSim-Paaren steigt die Zahl der erwarteten Verbindungen im Normalmodus von 152 auf 153. Die Zahl unerwarteter Verbindungen bleibt bei 25. Die Spearman-Korrelation fällt leicht von 0,743 auf 0,741. Auf 986 deutschen SimLex-Paaren kommen zwei Verbindungen unterhalb der menschlichen Bewertung 5 hinzu, „Tiefe und Ausmaß“ sowie „genießen und unterhalten“. Die Verbesserung betrifft vor allem bestimmte Schreibweisen und Mehrdeutigkeiten. Ein allgemeiner Qualitätsgewinn über alle Wortpaare lässt sich daraus nicht ableiten.

Der Katalog bleibt auf dem Stand seiner Erzeugung unter v8. Bei 87 der 6.144 zusätzlichen Rätsel bietet v9 im Normalmodus einen kürzeren Weg innerhalb der vorgegebenen Kette. Hinweise überspringen verzichtbare Schritte. Die Referenz für die Punkteberechnung bleibt auf v5 festgelegt.

## Wortschatz v8 vom 14.12.2026

Mit `de-relations-v8` wurde der Wortschatz erweitert. Die Schwellen und die Berechnung aus v7 bleiben erhalten. Abgeschlossene Runden behalten ihre gespeicherte Regelversion. Die Erweiterung fügt 58.133 Wörter mit eigenen fastText-Vektoren und 98.276 Wörterbuchbeziehungen hinzu. 40.597 der neuen Wörter haben zusätzlich einen Numberbatch-Vektor. Alle 69.371 bisherigen Numberbatch-Vektoren und ihre Kalibrierung sind unverändert.

| Umfang nach Prüfung mit der Spiel-Engine | v7 | v8 |
| --- | ---: | ---: |
| Eingaben mit 3 bis 24 Buchstaben | 103.363 | 437.751 |
| Unterschiedliche Grundformen im Spiel | 88.398 | 146.531 |
| Eigene fastText-Vektoren | 102.599 | 160.732 |
| Numberbatch-Vektoren | 69.371 | 109.968 |

Die 276.255 zusätzlichen Beugungen teilen die Bewertung der zugehörigen Grundform. Zum Beispiel zählen „Wasserpumpe“ und „Wasserpumpen“ zusammen als ein Begriff. Der Datenbau berücksichtigt nur eindeutig zugeordnete Formen mit grammatischer Kennzeichnung. Die zusätzliche Datenmenge für die Wortmodelle und Wörterbuchbelege beträgt rund 27,3 MB vor HTTP-Kompression. Der Browser entpackt die Beugungen und Beziehungen lokal.

Quellen und Aufbau stehen in den Datennachweisen für [fastText](data/fasttext/NOTICE.md), [Wiktionary](data/relationships/NOTICE.md) und [Numberbatch](data/numberbatch/NOTICE.md).

## Wortabgleich v7 vom 14.12.2026

Mit `de-relations-v7` kam ConceptNet Numberbatch hinzu. Abgeschlossene, verbuchte Runden behalten ihre gespeicherte Version. Die Schwellen bleiben bei 50,0 % und 60,0 %. Die Referenzwege und die Punkteformel bleiben unverändert.

### Beispiel aus dem Tagesrätsel „Saft – Krankenhaus“

Der Regressionstest in [tests/engine.test.js](tests/engine.test.js) vergleicht alle 231 Paare des gemeldeten 22-Wörter-Bretts. Im Normalmodus steigen die Verbindungen von 25 auf 46. Die Anzeige zeichnet davon 44, weil sie in dichten Gruppen schwächere Linien ausblendet. Im Hardmode steigen die Verbindungen von 9 auf 17.

| Wortpaar | v6 | v7 |
| --- | ---: | ---: |
| Schnitt – Verletzung | 4,9 % | 58,8 % |
| Schnitt – Skalpell | 45,4 % | 61,2 % |
| Krankenhaus – Verletzung | 19,0 % | 53,6 % |
| Operation – Krankenhaus | 45,9 % | 55,6 % |
| Arzt – Operation | 34,4 % | 54,0 % |
| Anatomie – Organ | 37,6 % | 71,8 % |
| Arbeiten – Beschäftigung | 25,4 % | 57,1 % |
| Verletzung – Notfall | 30,8 % | 30,8 % |

### Wahl des Modells

[ConceptNet Numberbatch 19.08](https://github.com/commonsense/conceptnet-numberbatch) verbindet Textvektoren mit einem mehrsprachigen Wissensgraphen. Bei den 326 deutschen WordSim-Paaren mit beiden Vektoren erreicht der reine Kosinus der ausgelieferten Numberbatch-Daten eine Spearman-Korrelation von 0,779 mit menschlichen Bewertungen. Der fastText-Kosinus erreicht 0,667. Auf 951 gemeinsamen SimLex-Paaren liegen die Werte bei 0,646 und 0,417.

In einem Vorversuch mit [multilingual MiniLM](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2) und [multilingual E5 small](https://huggingface.co/intfloat/multilingual-e5-small) lagen die WordSim-Korrelationen bei 0,333 und 0,308. Dafür wurden 337 Paare als einzelne, am Anfang großgeschriebene Grundformen mit den quantisierten ONNX-Exporten von Xenova, Mittelwert über die nicht maskierten Tokens und bei E5 dem Präfix `query: ` verglichen. Das Ergebnis gilt für diese Eingabemethode. Beide Satzmodelle sind für andere Aufgaben konzipiert.

### Berechnung

1. Die bisherige Wertung läuft einschließlich der Definitionen weiter. Bei einem schwachen Treffer oder einem reinen Kontextbezug darf das neue Modell den Wert verbessern. Explizite Wörterbuchtreffer bleiben erhalten. Unbekannte Wörter und Begriffe ohne Numberbatch-Vektor behalten die bisherige Behandlung.
2. Das zusätzliche Signal kombiniert 70 % Numberbatch-Kosinus mit 30 % fastText-Kosinus. Für eng besiedelte Bereiche steigt die Anforderung anhand der lokalen Nachbarschaft beider Wörter. Stark abweichende Signale werden begrenzt, damit etwa „Apple“ und „Apfel“ getrennt bleiben.
3. Bei Mehrdeutigkeit darf ein einzelner OpenThesaurus-Synonymschritt mit einer belegten Oberbegriffsbeziehung oder zusätzlicher Stützung in beiden Modellen helfen. So lässt sich „Schnitt“ über „Schnittwunde“ als Verletzung erkennen. Die Regeln gelten unabhängig vom aktuellen Brett.
4. Der Browser lädt zusätzlich 11.252.897 Byte für 69.371 Begriffe. [Datenbau, Quelle und Lizenz](data/numberbatch/NOTICE.md) dokumentieren die Vier-Bit-Quantisierung und die Kalibrierung.

### Vergleich mit menschlichen Urteilen

Das [deutsche WordSim-353](https://github.com/nmrksic/eval-multilingual-simlex/tree/357851b264ca5c031c707a4f2b0acd9344aa287e/evaluation) enthält in dieser Datei 350 Zeilen mit Bewertungen. Semantio deckt in beiden Versionen 337 davon ab. Die Auswertung zählt jede Zeile, auch umgekehrte Paare. Die Grenze 5/10 entspricht der bisherigen Auswertung des Projekts.

| WordSim | v6 | v7 |
| --- | ---: | ---: |
| Normalmodus, verknüpft bei Bewertung ≥ 5 (189) | 119 | 148 |
| Normalmodus, verknüpft bei Bewertung < 5 (148) | 14 | 25 |
| Hardmode, verknüpft bei Bewertung ≥ 5 | 88 | 107 |
| Hardmode, verknüpft bei Bewertung < 5 | 6 | 6 |
| Normalmodus, Mittel aus Sensitivität und Spezifität | 76,8 % | 80,7 % |
| Spearman-Korrelation | 0,693 | 0,741 |

Auch bei gleicher Zahl schwächer bewerteter Verbindungen bleibt ein Vorteil. Mit höchstens 25 Verbindungen unterhalb der menschlichen Bewertung 5 erreicht v6 selbst bei nachträglich optimierter Schwelle maximal 140 der 189 höher bewerteten Paare. V7 erreicht 148 bei der regulären Spielschwelle. Die Daten und das Beispielbrett dienten der Modellauswahl und Kalibrierung. Sie sind kein unabhängiger Blindtest.

SimLex-999 bewertet engere Bedeutungsähnlichkeit. Bei 981 abgedeckten Paaren steigt die Rangkorrelation von 0,487 auf 0,573. Bei einer binären Auswertung mit derselben Grenze von 5 sinkt das Mittel aus Sensitivität und Spezifität von 66,9 % auf 64,2 %. Das Spiel akzeptiert auch Gegensätze und thematische Assoziationen. Es bleiben Fehlverbindungen und Lücken, etwa „Verletzung – Notfall“.

Zum Nachmessen mit Node.js 22 oder neuer aus dem Projektverzeichnis:

```sh
git clone https://github.com/nmrksic/eval-multilingual-simlex.git /tmp/semantio-eval
git -C /tmp/semantio-eval checkout 357851b264ca5c031c707a4f2b0acd9344aa287e
node scripts/evaluate-relatedness.mjs /tmp/semantio-eval/evaluation/ws-353/wordsim353-german.txt
node scripts/evaluate-relatedness.mjs /tmp/semantio-eval/evaluation/simlex-german.txt
npm test
```

## Frühere Versionen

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
