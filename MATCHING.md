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
