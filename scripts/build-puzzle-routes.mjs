import {readFile, writeFile} from 'node:fs/promises';
import {HARD_ATTEMPT_LIMIT, HARD_LINK_THRESHOLD, LINK_THRESHOLD, PREVIOUS_SCORING_VERSION, loadLexicon, normalize, PAIRS} from '../engine.js';
import {DAILY_ROUTES} from '../data/daily/catalog-v1.js';
import {HARD_LEGACY_ROUTES} from '../data/daily/hard-legacy.js';

const root = new URL('../', import.meta.url);
const lexicon = await loadLexicon(undefined, async path => {
  const bytes = await readFile(new URL(path.split('?')[0], root));
  return {
    ok: true,
    json: async () => JSON.parse(bytes),
    arrayBuffer: async () => Uint8Array.from(bytes).buffer,
  };
});

// Add familiar concepts to connect topics that are sparse at the hard threshold.
const bridges = `
silber bronze kupfer diamant platin edelmetall medaille goldmedaille edelstein schmuck
kette ring perle seil armband ohrringe schleife stange serie abfolge folge reihe kettenglied schlauch
klinik gefängnis gesundheitswesen hospital klinikum stationär krankenschwester spital pflegeheim rettungsdienst
pflege medizinisch pfleger notaufnahme operation behandlung arzt heilung erkrankung
königin thron krönung krönen monarch herrscher monarchie prinzessin prinz palast königshaus königreich
gerät handy fax tablet laptop notebook rechner drucker festplatte prozessor sensor pc anruf anrufen klingel
mobiltelefon telefonieren festnetz kommunikation telefonnummer email mail modem internetzugang verkabelung
information kunde angabe hinweis zeitung bericht ereignis botschaft meldung auskunft neuigkeit mitteilung bescheid
warnung bekanntmachung botschafter erzählen geschichte zeitschrift
ecke innenstadt kanal hauptstraße bundesstraße kreuzung landstraße allee fahrbahn damm fußgängerzone gasse
hausnummer spur ausfahrt einfahrt autobahn verkehr
schlag kugel korb torwart ballett spielfeld pfosten wurf elfmeter zweikampf torhüter tor spieler
werfen schießen torschuss abschlag volley schlager schläger
entwicklung aktivität bewegen handlung trend haltung verschiebung dynamik rhythmus berührung strömung
beweglich beweglichkeit fortschritt antrieb geräusch gang
schließen code abschließen anschließen verschließen schließung verschlüsselung verschlüsseln vorhängeschloss
türschloss schlossriegel öffnung öffnen türgriff schlüsselbund schlüsselwort
gruppe saison team auswahl verein liga trainer truppe meisterschaft turnier nation sportler kapitän
besatzung schiedsrichter halbzeit heimspiel wettkampf trikot fußballer pokal
teil mitglied punkt element bestandteil komponente modul gliederung baustein rohr bolzen schwert zubehör körperteil einzelteil
aufnahme fotografie fotograf fotografieren linse mikrofon webcam objektiv megapixel blende drohne
digitalkamera bildqualität verschluss lichtbild optik lupe
abenteuer wunder geheimnis phänomen raten erraten quiz puzzle herausforderung aufgabe knacknuss lösen lösung detektiv frage antwort
erinnern gedanke andenken kreativität neugier mobilität straßenverkehr verkehrsmittel lärm bahn eisenbahn gleis
text buchstabe zeile formulierung unternehmen gebäude planet satellit weltraum
`;
const vocabulary = await readFile(new URL('data/associations.txt', root), 'utf8');
const words = [...new Set([
  ...`${vocabulary} ${bridges}`.trim().split(/\s+/).map(normalize),
  ...HARD_LEGACY_ROUTES.flat(),
])].filter(word => /^[a-zäöüß]{3,24}$/.test(word) && lexicon.has(word) && lexicon.canonical(word) === word);
const index = new Map(words.map((word, id) => [word, id]));
const neighbors = words.map(() => []);
for (let i = 0; i < words.length; i++) {
  for (let j = i + 1; j < words.length; j++) {
    const score = lexicon.score(words[i], words[j]);
    if (score >= LINK_THRESHOLD) {
      neighbors[i].push({id: j, score});
      neighbors[j].push({id: i, score});
    }
  }
}

function routeFinder(threshold, attemptLimit) {
  const pathsByStart = new Map();
  return function findPath(start, end) {
    const startId = index.get(start);
    const endId = index.get(end);
    if (startId === undefined || endId === undefined) {
      throw new Error(`Missing puzzle endpoint for ${start} → ${end}`);
    }
    if (!pathsByStart.has(startId)) {
      // Match the game's preference for shorter paths, then stronger connections.
      const paths = new Map([[startId, {parent: null, steps: 0, strength: 0}]]);
      const queue = [startId];
      for (const from of queue) {
        const {steps, strength} = paths.get(from);
        if (steps >= attemptLimit + 1) continue;
        for (const {id, score} of neighbors[from]) {
          if (score < threshold) continue;
          const known = paths.get(id);
          const next = {parent: from, steps: steps + 1, strength: strength + score};
          if (!known) queue.push(id);
          if (!known || (known.steps === next.steps && known.strength < next.strength)) paths.set(id, next);
        }
      }
      pathsByStart.set(startId, paths);
    }
    const paths = pathsByStart.get(startId);
    if (!paths.has(endId)) throw new Error(`No route at ${threshold} for ${start} → ${end}`);
    const route = [];
    for (let id = endId; id !== null; id = paths.get(id).parent) route.push(words[id]);
    return route.reverse();
  };
}


const normalPath = routeFinder(LINK_THRESHOLD, 48);
const hardPath = routeFinder(HARD_LINK_THRESHOLD, HARD_ATTEMPT_LIMIT);
function paths(route) {
  const start = route[0];
  const end = route.at(-1);
  if (lexicon.score(start, end) >= LINK_THRESHOLD) {
    throw new Error(`Direct connection between puzzle endpoints ${start} → ${end}`);
  }
  const valid = route.slice(1).every((word, i) => lexicon.score(route[i], word) >= LINK_THRESHOLD)
    && new Set(route.map(word => lexicon.canonical(word))).size === route.length;
  const normal = valid ? route : normalPath(start, end);
  const hard = hardPath(start, end);
  return [normal.slice(1, -1), hard.slice(1, -1)];
}
const dailyRoutes = DAILY_ROUTES.map(paths);
const practiceRoutes = PAIRS.map(([a, b]) => paths(lexicon.route(a, b, PREVIOUS_SCORING_VERSION)));
const rows = routes => routes.map(route => '  ' + JSON.stringify(route)).join(',\n');
await writeFile(new URL('data/daily/routes-v4.js', root),
  `// Generated by scripts/build-puzzle-routes.mjs. Pairs follow catalog-v1.js and PAIRS.\n` +
  `export const DAILY_STEPS = [\n${rows(dailyRoutes)}\n];\n` +
  `export const PRACTICE_STEPS = [\n${rows(practiceRoutes)}\n];\n`);
console.log(`Verified ${dailyRoutes.length} daily and ${practiceRoutes.length} practice routes for both thresholds.`);
