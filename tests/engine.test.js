import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Lexicon,MODEL_VERSION,SCORING_VERSION,VOCABULARY_VERSION,POINTS_VERSION,NUMBERBATCH_VERSION,DEFINITION_VERSION,SUPPLEMENT_VERSION,PREVIOUS_SCORING_VERSION,LEGACY_SCORING_VERSION,LINK_THRESHOLD,HARD_LINK_THRESHOLD,PREVIOUS_HARD_LINK_THRESHOLD,HARD_ATTEMPT_LIMIT,normalize,links,boardPath,averagePathStrength,puzzlePoints,puzzleReference,referencePuzzlePoints,formatPuzzlePoints,PAIRS,legacyDailyPair,dateKey,formatScore,loadLexicon} from '../engine.js';
import {ARCHIVE_START, DAILY_COUNT, unplayedDaily, dailyPair, dailyRoute, practiceRoute, hardLegacyRoute} from '../daily-puzzles.js';
import {specialFor} from '../christmas.js';
import {EXTRA_ROUTES} from '../data/daily/extension.js';
import {DAILY_ROUTES, DAILY_START, MAX_ENDPOINT_SIMILARITY} from '../data/daily/catalog-v1.js';
const manifest=JSON.parse(readFileSync(new URL('../data/fasttext/manifest.json',import.meta.url)));
const lexicon = await loadLexicon(undefined, async url => {
  const bytes = readFileSync(new URL('../' + url.split('?')[0], import.meta.url));
  return {ok:true, json:async () => JSON.parse(bytes), arrayBuffer:async () => Uint8Array.from(bytes).buffer};
});
test('Supplemented compounds retain distinct contextual scores and preserve archived results', () => {
  for (const related of ['Frost','Kälte']) {
    const value = lexicon.score('Eisblock',related);
    assert.ok(value >= LINK_THRESHOLD);
    assert.equal(value,lexicon.score(related,'Eisblock'));
    const archived = lexicon.score('Eisblock',related,DEFINITION_VERSION);
    assert.equal(archived,lexicon.score('Eisblock',related,SUPPLEMENT_VERSION));
    assert.ok(value >= archived);
    assert.equal(lexicon.score('Eisblock',related,'de-relations-v4'),0);
  }
  for (const other of ['Burg','Verlies']) assert.ok(lexicon.score('Eisblock',other) < LINK_THRESHOLD);
  assert.ok(lexicon.score('Schneeball','Winter') > lexicon.score('Schneeball','Schreibtisch'));
});
test('German definitions support weak context across domains while holding back controls', () => {
 for (const [a, b] of [
  ['Webseite','Internet'], ['Webseite','Server'], ['Internet','Server'], ['Cloud','Internet'],
  ['Cloud','Server'], ['Socke','Fuß'], ['Krankheit','Krankenhaus'], ['Buch','Papier'],
 ]) {
  assert.ok(lexicon.score(a,b,SUPPLEMENT_VERSION) < LINK_THRESHOLD, a + '/' + b);
  const relation = lexicon.relation(a,b);
  assert.equal(relation.reason, 'definition', a + '/' + b);
  assert.ok(relation.score >= LINK_THRESHOLD);
  assert.deepEqual(lexicon.relation(b,a), relation);
 }
 for (const [a,b] of [['Klang','Körper'], ['Ufer','Waldgebiet'], ['Webseite','Himmel'], ['Cloud','Himmel']]) {
  assert.ok(lexicon.score(a,b) < LINK_THRESHOLD, a + '/' + b);
 }
 const board = ['webseite','himmel','cloud','internet','server'];
 assert.deepEqual(links(board,lexicon,SUPPLEMENT_VERSION), []);
 assert.ok(links(board,lexicon).length > 0);
 assert.deepEqual(boardPath(board,links(board,lexicon)), []);
 board.push('wolke');
 assert.ok(boardPath(board,links(board,lexicon)).length);
});
test('Numberbatch recovers missing links on the 14 December board without changing archived rounds', () => {
 const words = 'saft krankenhaus mensch arbeiten arbeit beschäftigung schnitt operation flüssigkeit körper anatomie beruf chirurg verletzung organ skalpell körperflüssigkeit gift arzt krebs vergiftung notfall'.split(' ');
 assert.deepEqual(dailyPair('2026-12-14'), words.slice(0, 2));
 const archived = links(words, lexicon, DEFINITION_VERSION);
 const current = links(words, lexicon);
 assert.equal(archived.length, 25);
 assert.ok(current.length >= 40);
 assert.ok(current.every(edge => edge.score >= LINK_THRESHOLD));
 for (const [a,b] of [
  ['schnitt','skalpell'], ['schnitt','verletzung'], ['anatomie','organ'],
  ['krankenhaus','operation'], ['arzt','notfall'], ['arbeiten','beschäftigung'],
  ['arzt','operation'], ['verletzung','krankenhaus'],
 ]) {
  const previous = lexicon.relation(a,b,DEFINITION_VERSION);
  const updated = lexicon.relation(a,b);
  assert.ok(previous.score < LINK_THRESHOLD && updated.score >= LINK_THRESHOLD, a + '/' + b);
  assert.equal(updated.cosine, previous.cosine);
  assert.deepEqual(updated, lexicon.relation(a,b,NUMBERBATCH_VERSION));
  assert.deepEqual(updated, lexicon.relation(b,a));
  assert.deepEqual(lexicon.relation(a,b,DEFINITION_VERSION), previous);
 }
 assert.equal(lexicon.relation('Schnitt','Verletzung').reason, 'sense');
 assert.equal(lexicon.relation('Schnitt','Skalpell').reason, 'numberbatch');
 assert.equal(lexicon.score('Schnitt','Verletzungen'), lexicon.score('Schnitt','Verletzung'));
 assert.ok(lexicon.score('Anatomie','Organ') >= HARD_LINK_THRESHOLD);
 for (const [a,b] of [['Saft','Krankenhaus'],['Arbeit','Operation'],['Gift','Skalpell'],['Schnitt','Beruf']]) {
  assert.ok(lexicon.score(a,b) < LINK_THRESHOLD, a + '/' + b);
 }
});

test('Football associations use German spelling variants and verified compounds only in v9', () => {
 assert.deepEqual(dailyPair('2026-12-21'), ['fußball', 'möbel']);
 assert.equal(SCORING_VERSION, 'de-relations-v9');
 for (const word of ['Tor', 'Trikot', 'Abseits', 'Spiel', 'Sportgerät']) {
  const prior = lexicon.score('Fußball', word, VOCABULARY_VERSION);
  const updated = lexicon.relation('Fußball', word);
  assert.ok(prior < LINK_THRESHOLD && updated.score >= LINK_THRESHOLD, word);
  assert.deepEqual(lexicon.relation(word, 'Fußball'), updated);
  assert.equal(lexicon.score('Fußball', word, VOCABULARY_VERSION), prior);
 }
 assert.equal(lexicon.relation('Fußball', 'Tor').reason, 'compoundSense');
 assert.equal(lexicon.relation('Fußball', 'Trikot').reason, 'numberbatch');
 assert.ok(lexicon.score('Trikot', 'Sportgerät') >= LINK_THRESHOLD);
 assert.equal(lexicon.canonical('Wasserpumpen', VOCABULARY_VERSION), 'wasserpumpe');
 assert.equal(lexicon.numberbatch.graphKey('fußball', lexicon), 'fussball');
 assert.equal(lexicon.numberbatch.graphKey('buße', lexicon), 'buße');
 for (const [a,b] of [['Fußball','Möbel'], ['Fußball','Tür'], ['Fußball','Tisch'], ['Klang','Körper'], ['Tennis','Tor']]) {
  assert.ok(lexicon.score(a,b) < LINK_THRESHOLD, a + '/' + b);
 }
});

test('Spelling and compound evidence generalize beyond sports', () => {
 for (const [a,b] of [['Straße','Verkehr'], ['Spaß','witzig'], ['Bank','Schalter']]) {
  assert.ok(lexicon.score(a,b,VOCABULARY_VERSION) < LINK_THRESHOLD);
  assert.ok(lexicon.score(a,b) >= LINK_THRESHOLD, a + '/' + b);
 }
 assert.equal(lexicon.relation('Bank','Schalter').reason, 'compoundSense');
 assert.notEqual(lexicon.canonical('Maße'), lexicon.canonical('Masse'));
});

test('Numberbatch supports different senses without transferring arbitrary synonym contexts', () => {
 for (const [a,b] of [['Film','Star'],['Essen','Frucht'],['Telefon','Kommunikation'],['Planet','Astronom']]) {
  assert.ok(lexicon.score(a,b,DEFINITION_VERSION) < LINK_THRESHOLD);
  assert.ok(lexicon.score(a,b) >= LINK_THRESHOLD, a + '/' + b);
 }
 for (const [a,b] of [['Lieferumfang','vollenden'],['mitbringen','verbreiten'],['Grundstück','Nähe']]) {
  assert.ok(lexicon.score(a,b) < LINK_THRESHOLD, a + '/' + b);
 }
 assert.equal(lexicon.numberbatch.cosine('unbekanntxyz','haus'),null);
 assert.ok(Math.abs(lexicon.numberbatch.cosine('haus','haus') - 1) < 1e-12);
});

test('New German headwords and their inflections have real scores and preserve v7 coverage', () => {
 assert.equal(lexicon.words.length - lexicon.expansionStart, 58133);
 assert.ok(Object.keys(lexicon.additionalForms).length > 100000);
 for (const [word, plural, related] of [
  ['Krankenhausaufenthalt','Krankenhausaufenthalte','Krankenhaus'],
  ['Wasserpumpe','Wasserpumpen','Pumpe'],
  ['Doppelbett','Doppelbetten','Bett'],
  ['Frühstücksbuffet','Frühstücksbuffets','Frühstück'],
  ['Notfallversorgung','Notfallversorgungen','Notfall'],
 ]) {
  assert.equal(lexicon.has(word,NUMBERBATCH_VERSION), false, word);
  assert.equal(lexicon.score(word,related,NUMBERBATCH_VERSION), null);
  assert.ok(lexicon.has(word) && lexicon.has(plural),word);
  assert.equal(lexicon.canonical(plural), normalize(word));
  assert.equal(lexicon.relation(plural,word).reason, 'form');
  assert.ok(Number.isFinite(lexicon.cosine(word,related)));
  assert.equal(lexicon.cosine(plural,related),lexicon.cosine(word,related));
  assert.equal(lexicon.score(plural,related),lexicon.score(word,related));
  assert.ok(lexicon.score(word,related) >= LINK_THRESHOLD, word);
 }
 assert.equal(lexicon.has('xyzabcxyz'),false);
 assert.notEqual(lexicon.canonical('aae'), 'albanisch');
 assert.ok(lexicon.score('Wasserpumpe','Gedicht') < LINK_THRESHOLD);
});

test('German normalization and vector coverage',()=>{assert.equal(normalize('  BÄUME  '),'bäume');for(const word of ['Wasser','Bäume','Straße','Sonnenlicht','Erdbeere','Himbeere'])assert.ok(lexicon.has(word),word);assert.ok(!lexicon.has('xyzabcxyz'));assert.equal(lexicon.score('xyzabcxyz','wasser'),null);});
test('Cosine uses vector direction, supports negative values, and is symmetric',()=>{
 const vectors=new Int8Array(900);vectors[0]=3;vectors[1]=4;vectors[300]=6;vectors[301]=8;vectors[600]=-3;vectors[601]=-4;
 const model=new Lexicon({version:MODEL_VERSION,dimensions:300,count:3,words:['eins','zwei','drei'],routes:{}},vectors);
 assert.equal(model.cosine('eins','zwei'),1);assert.equal(model.cosine('eins','drei'),-1);assert.equal(model.cosine('zwei','eins'),1);
 assert.throws(()=>new Lexicon({...manifest,count:1},new Int8Array(0)),/Ungültige/);
});
test('Real model distinguishes everyday associations from unrelated controls',()=>{
 for(const [a,b,unrelated] of [['hund','katze','computer'],['erdbeere','himbeere','bahnhof'],['kaffee','tee','flugzeug'],['sonne','mond','schuh'],['meer','ozean','tastatur'],['auto','fahrzeug','banane']]){
  const similar=lexicon.score(a,b),control=lexicon.score(a,unrelated);
  assert.ok(similar!==null&&control!==null,`${a}/${b}/${unrelated}: coverage`);
  assert.ok(similar>control+.15,`${a}/${b}: ${similar} vs ${control}`);
  assert.equal(similar,lexicon.score(b,a));
 }
 const scores=['katze','tier','computer','sonne'].map(w=>lexicon.score('hund',w));assert.ok(new Set(scores).size===4,'Continuous scores replace group constants');
});
test('Every shipped puzzle is solvable with the actual quantized vectors and top-five rule',()=>{
 for(const [a,b] of PAIRS){const route=practiceRoute(a,b);assert.equal(route[0],a);assert.equal(route.at(-1),b);assert.equal(new Set(route.map(w=>lexicon.canonical(w))).size,route.length);assert.ok(route.length>=3&&route.length<40,`${a} → ${b}: ${route.length}`);assert.ok(lexicon.score(a,b)<LINK_THRESHOLD,`${a}/${b} starts disconnected`);for(let i=1;i<route.length;i++)assert.ok(lexicon.score(route[i-1],route[i])>=LINK_THRESHOLD,`${route[i-1]}/${route[i]}`);const words=[a,b,...route.slice(1,-1)];assert.ok(boardPath(words,links(words,lexicon)).length,`${a} → ${b}`);assert.deepEqual(practiceRoute(b,a),[...route].reverse());}
});
test('Only a continuous path wins',()=>{assert.deepEqual(boardPath(['meer','wolke','wasser'],[{a:0,b:2,score:.64}]),[]);assert.deepEqual(boardPath(['meer','wolke','wasser','regen'],[{a:0,b:2},{a:2,b:3},{a:3,b:1}]),[0,2,3,1]);});
test('Top-five pruning drops an edge only when neither endpoint ranks it in its top five',()=>{
 const words=Array.from({length:8},(_,i)=>String(i)),score=(a,b)=>a===b?1: a==='0'||b==='0'?.5+Number(a==='0'?b:a)/100:.9;
 const edges=links(words,{score});assert.ok(!edges.some(e=>e.a===0&&e.b===1));assert.ok(edges.some(e=>e.a===0&&e.b===7));
});
test('Scores show enough precision at the linking boundary',()=>{assert.equal(formatScore(.49949),'49,9 %');assert.equal(formatScore(.4995),'50,0 %');assert.equal(formatScore(null),'–');});
test('Daily selection is deterministic and local date avoids UTC rollover',()=>{assert.deepEqual(legacyDailyPair('2026-11-16'),legacyDailyPair('2026-11-16'));assert.equal(dateKey(new Date(2026,0,2,0,1)),'2026-01-02');});
test('Actual shard loader verifies all data and reports completed progress',async()=>{
 let progress=0;const model=await loadLexicon((loaded,total)=>{assert.ok(loaded<=total);progress=loaded/total;},async url=>{
  const path=new URL('../'+url.split('?')[0],import.meta.url),data=readFileSync(path);
  return {ok:true,json:async()=>JSON.parse(data),arrayBuffer:async()=>Uint8Array.from(data).buffer};
 });assert.equal(progress,1);assert.equal(model.score('hund','katze'),lexicon.score('hund','katze'));
 assert.equal(model.relation('smartwatch','uhr').reason,'kind');
});
test('Missing and corrupt shards fail rather than falling back to old scores',async()=>{
 const fetchData=async url=>{
  const bytes=readFileSync(new URL('../'+url.split('?')[0],import.meta.url));
  return {ok:true,json:async()=>JSON.parse(bytes),arrayBuffer:async()=>Uint8Array.from(bytes).buffer};
 };
 for (const [failure, error] of [
  [{ok:false}, /Numberbatch/],
  [{ok:true, arrayBuffer:async()=>new ArrayBuffer(1)}, /Unvollständige Numberbatch/],
  [{ok:true, arrayBuffer:async()=>new ArrayBuffer(readFileSync(new URL('../data/numberbatch/de-19.08.i4',import.meta.url)).length)}, /Prüfsumme/],
 ]) {
  await assert.rejects(loadLexicon(undefined, url=>url.includes('/numberbatch/') ? failure : fetchData(url)), error);
 }
 for (const asset of ['fasttext/vocabulary-v8.json','fasttext/vocabulary-v8.i8','relationships/vocabulary-v8.bin']) {
  await assert.rejects(loadLexicon(undefined, url=>url.includes(asset) ? {ok:false} : fetchData(url)), /Wortschatz/);
 }
 await assert.rejects(loadLexicon(()=>{},async url=>url.endsWith('.i8')||url.includes('.i8?')?{ok:false}:fetchData(url)),/geladen/);
 await assert.rejects(loadLexicon(()=>{},async url=>url.includes('/vectors-')?{ok:true,arrayBuffer:async()=>new ArrayBuffer(1)}:fetchData(url)),/Unvollständige/);
 await assert.rejects(loadLexicon(()=>{},async url=>url.includes('/vectors-')?{ok:true,arrayBuffer:async()=>new ArrayBuffer(manifest.shards.find(s=>url.includes(s.file)).rows*300)}:fetchData(url)),/Prüfsumme/);
 await assert.rejects(loadLexicon(()=>{},async url=>url.includes('forms.json?')?{ok:false}:fetchData(url)),/Sprachdaten/);
 await assert.rejects(loadLexicon(()=>{},async url=>url.includes('forms.json?')?{ok:true,arrayBuffer:async()=>new ArrayBuffer(readFileSync(new URL('../data/relationships/forms.json',import.meta.url)).length)}:fetchData(url)),/Prüfsumme/);
});

test('User examples and independent positive/negative controls match expected playability',()=>{
 const gold=JSON.parse(readFileSync(new URL('./fixtures/relationship-quality.json',import.meta.url)));
 for(const [a,b] of gold.positive){assert.ok(lexicon.has(a)&&lexicon.has(b),a+'/'+b+' vocabulary');assert.ok(lexicon.score(a,b)>=LINK_THRESHOLD,`${a}/${b}: ${lexicon.score(a,b)}`);}
 for(const [a,b] of gold.negative){assert.ok(lexicon.has(a)&&lexicon.has(b),a+'/'+b+' vocabulary');assert.ok(lexicon.score(a,b)<LINK_THRESHOLD,`${a}/${b}: ${lexicon.score(a,b)}`);}
});
test('Dictionary-backed German compounds match their own components without linking the components', () => {
 for (const [a, b] of [
  ['spielen', 'Spielplatz'], ['schreiben', 'Schreibtisch'], ['lesen', 'Leselampe'],
  ['Tisch', 'Tischbein'], ['Buch', 'Bücherregal'],
  ['Spielplätze', 'spielen'], ['Klang', 'Klangkörper'], ['Körper', 'Klangkörper'],
 ]) {
  const relation = lexicon.relation(a, b);
  assert.equal(relation.reason, 'compound', a + '/' + b);
  assert.ok(relation.score >= HARD_LINK_THRESHOLD);
  assert.deepEqual(lexicon.relation(b, a), relation);
 }
 assert.equal(lexicon.canonical('Spielplätze'), 'spielplatz');
 assert.equal(lexicon.relation('Bein', 'Tischbein').reason, 'kind');
 assert.ok(Number.isFinite(lexicon.cosine('Klang', 'Klangkörper')));
 assert.ok(lexicon.score('Klang', 'Körper', PREVIOUS_SCORING_VERSION) >= LINK_THRESHOLD);
 assert.ok(lexicon.score('Klang', 'Körper') < LINK_THRESHOLD);
 assert.ok(lexicon.score('spielen', 'Spielplatz', PREVIOUS_SCORING_VERSION) < LINK_THRESHOLD);
 assert.ok(lexicon.score('Eis', 'Eisen') < LINK_THRESHOLD);
 assert.ok(lexicon.score('Eis', 'Eisenbahn') < LINK_THRESHOLD);
 assert.notEqual(lexicon.canonical('heiß'), lexicon.canonical('heißen'));
 assert.ok(lexicon.score('heiß', 'kalt') >= LINK_THRESHOLD);
 assert.ok(lexicon.score('heißen', 'kalt') < LINK_THRESHOLD);
});

test('Inflected forms share dictionary concepts and recover absent lemma vectors',()=>{
 assert.equal(lexicon.canonical('Vitamin'),lexicon.canonical('Vitamine'));
 assert.equal(lexicon.canonical('Baum'),lexicon.canonical('Bäume'));
 assert.equal(lexicon.canonical('Haus'),lexicon.canonical('Häuser'));
 assert.equal(lexicon.score('Vitamin','Obst'),lexicon.score('Vitamine','Obst'));
 assert.ok(lexicon.has('Nährstoff'));assert.equal(lexicon.canonical('Nährstoff'),lexicon.canonical('Nährstoffe'));
 assert.notEqual(lexicon.canonical('Buch'),lexicon.canonical('Buche'));
 assert.notEqual(lexicon.canonical('Arbeit'),lexicon.canonical('arbeiten'));
});
test('Connections explain dictionary and context evidence, without pretending they are raw cosine',()=>{
 const family=lexicon.relation('Arbeit','überarbeitet');assert.equal(family.reason,'derivation');assert.ok(family.score>=LINK_THRESHOLD);assert.ok(family.cosine<0);
 const context=lexicon.relation('Vitamin','Obst');assert.equal(context.reason,'source');assert.ok(context.score>=LINK_THRESHOLD);
 assert.equal(lexicon.relation('Vitamin','Vitamine').reason,'form');
 assert.equal(lexicon.relation('xyzabcxyz','Obst').score,null);
});
test('Pruned visual graph retains bridges between dense semantic clusters',()=>{
 const words=Array.from({length:12},(_,i)=>String(i));
 const group=i=>i===0||(i>=2&&i<=6)?0:1;
 const score=(a,b)=>group(+a)===group(+b)?.9:([+a,+b].sort((x,y)=>x-y).join(':')==='6:7'?.55:0);
 const edges=links(words,{score});assert.ok(edges.some(e=>e.a===6&&e.b===7));assert.ok(boardPath(words,edges).length);
});

test('Legacy scores remain reproducible', () => {
 assert.equal(puzzlePoints(3, 8, .543), 8_954);
 assert.equal(puzzlePoints(5, 6, .660), 8_965);
 assert.equal(puzzlePoints(4, 11, .656), 8_565);
});

test('The reported Englisch–Fuß results can be compared on the same scale', () => {
 const reference = puzzleReference(dailyRoute('2026-12-10'), lexicon, SUPPLEMENT_VERSION, LINK_THRESHOLD);
 assert.equal(reference.intermediateWords, 3);
 assert.equal(referencePuzzlePoints(3, 9, .679, reference, 3), 9_641);
 assert.equal(referencePuzzlePoints(4, 14, .623, reference, 3), 9_218);
 assert.equal(formatPuzzlePoints(9_641), '9.641');
});

test('Shorter football solutions outweigh five extra attempts in v4, while v3 stays reproducible', () => {
 const ref = puzzleReference(dailyRoute('2026-12-21'), lexicon, SUPPLEMENT_VERSION, LINK_THRESHOLD);
 assert.equal(POINTS_VERSION, 4);
 assert.equal(ref.intermediateWords, 2);
 assert.equal(referencePuzzlePoints(2, 8, ref.strength, ref, 3), referencePuzzlePoints(4, 4, ref.strength, ref, 3));
 assert.equal(referencePuzzlePoints(2, 8, ref.strength, ref), 9850);
 assert.equal(referencePuzzlePoints(3, 3, ref.strength, ref), 9825);
 assert.equal(referencePuzzlePoints(4, 4, ref.strength, ref), 9650);
 assert.ok(referencePuzzlePoints(2, 8, LINK_THRESHOLD, ref) > referencePuzzlePoints(3, 3, 1, ref));
 assert.ok(referencePuzzlePoints(3, 3, LINK_THRESHOLD, ref) > referencePuzzlePoints(2, 10, 1, ref));
});

test('Strength breaks efficiency ties and cannot reverse the ranking across tiers', () => {
 const reference = {intermediateWords: 3, strength: .627};
 assert.equal(referencePuzzlePoints(3, 3, .627, reference), 10_000);
 assert.equal(referencePuzzlePoints(2, 9, .627, reference), 10_000);
 assert.ok(referencePuzzlePoints(3, 3, .8, reference) > 10_000);
 assert.ok(referencePuzzlePoints(3, 3, .55, reference) < 10_000);
 assert.ok(referencePuzzlePoints(2, 2, .5, reference) > referencePuzzlePoints(2, 3, .8, reference));
 assert.equal(referencePuzzlePoints(4, 6, .6, reference), referencePuzzlePoints(3, 12, .6, reference));
 assert.ok(referencePuzzlePoints(4, 6, .8, reference) > referencePuzzlePoints(3, 12, .6, reference));
 for (let attempts = 1; attempts <= 48; attempts++) {
  for (let intermediateWords = 1; intermediateWords <= attempts; intermediateWords++) {
   const points = referencePuzzlePoints(intermediateWords, attempts, LINK_THRESHOLD, reference);
   assert.ok(points > 0 && Number.isInteger(points));
   if (attempts < 48) assert.ok(points > referencePuzzlePoints(intermediateWords, attempts + 1, 1, reference));
   if (intermediateWords < attempts) assert.ok(points > referencePuzzlePoints(intermediateWords + 1, attempts, 1, reference));
  }
 }
});

test('Every published daily and practice reference earns at least 10,000 points in both modes', () => {
 for (const hard of [false, true]) {
  const threshold = hard ? HARD_LINK_THRESHOLD : LINK_THRESHOLD;
  const limit = hard ? HARD_ATTEMPT_LIMIT : 48;
  const start = Date.parse(DAILY_START + 'T00:00:00Z');
  const daily = Array.from({length: DAILY_COUNT}, (_, i) => {
   const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
   return {route: dailyRoute(date, hard), version: specialFor(date)?.referenceVersion ?? SUPPLEMENT_VERSION};
  });
  const practice = PAIRS.map(([a, b]) => ({route: practiceRoute(a, b, hard), version: SUPPLEMENT_VERSION}));
  for (const {route, version} of [...daily, ...practice]) {
   const reference = puzzleReference(route, lexicon, version, threshold);
   assert.ok(reference, route.join(' → '));
   assert.equal(referencePuzzlePoints(
    reference.intermediateWords, reference.intermediateWords, reference.strength, reference,
   ), 10_000);
   const sent = [reference.route[0], reference.route.at(-1)];
   let points;
   for (const word of reference.route.slice(1, -1)) {
    sent.push(word);
    const edges = links(sent, lexicon, SCORING_VERSION, threshold);
    const winning = boardPath(sent, edges);
    if (!winning.length) continue;
    assert.ok(sent.length - 2 <= limit);
    points = referencePuzzlePoints(winning.length - 2, sent.length - 2, averagePathStrength(winning, edges), reference);
    break;
   }
   assert.ok(points >= 10_000, route.join(' → '));
  }
 }
});

test('The shortest path uses the stronger chain when multiple paths have the same length', () => {
 const words = ['start', 'ziel', 'schwach', 'stark', 'umweg', 'länger'];
 const edges = [
  {a: 0, b: 2, score: .6}, {a: 2, b: 1, score: .6},
  {a: 0, b: 3, score: .8}, {a: 3, b: 1, score: .9},
  {a: 0, b: 4, score: .99}, {a: 4, b: 5, score: .99}, {a: 5, b: 1, score: .99},
 ];
 const path = boardPath(words, edges);
 assert.deepEqual(path, [0, 3, 1]);
 assert.ok(Math.abs(averagePathStrength(path, edges) - .85) < 1e-12);
});

test('Direct lexical links cover specific nouns and report their reason symmetrically', () => {
 for (const [a, b, reason] of [
  ['Smartwatch', 'Uhr', 'kind'],
  ['Armbanduhr', 'Uhr', 'kind'],
  ['Wanduhr', 'Uhr', 'kind'],
  ['Stunde', 'Zeitmessung', 'unit'],
  ['Uhr', 'Zeitmessung', 'purpose'],
  ['Apfel', 'Apfelsaft', 'ingredient'],
 ]) {
  assert.equal(lexicon.relation(a, b).reason, reason, a + '/' + b);
  assert.equal(lexicon.relation(b, a).reason, reason, b + '/' + a);
  assert.ok(lexicon.score(a, b) >= LINK_THRESHOLD);
 }
 assert.ok(Number.isFinite(lexicon.cosine('Wanduhr', 'Uhr')));
 assert.ok(lexicon.score('Wanduhr', 'Computer') < LINK_THRESHOLD);
});

test('A single inflected form does not unlock a shortcut, while completed boards can use their original rules', () => {
 const board = ['hund', 'computer', 'roboter'];
 assert.deepEqual(boardPath(board, links(board, lexicon)), []);
 assert.deepEqual(boardPath(board, links(board, lexicon, LEGACY_SCORING_VERSION)), [0, 2, 1]);
 const hint = practiceRoute('hund', 'computer');
 assert.ok(hint.length >= 4);
 assert.ok(!hint.slice(1, -1).every(word => word === 'roboter'));
});

test('The fruit stays separate from the brand while devices connect to their category', () => {
 const board = ['apfel', 'uhr', 'apple', 'smartwatch', 'armbanduhr', 'zeitmessung', 'stunde'];
 const edges = links(board, lexicon);
 assert.ok(edges.some(edge => edge.a === 1 && edge.b === 3));
 assert.ok(edges.some(edge => edge.a === 5 && edge.b === 6));
 assert.deepEqual(boardPath(board, edges), []);
});


test('Hardmode requires stronger links and accepts scores at its threshold', () => {
 const words = ['wasser', 'papier'];
 assert.equal(links(words, {score: () => .57}).length, 1);
 assert.equal(links(words, {score: () => .57}, undefined, PREVIOUS_HARD_LINK_THRESHOLD).length, 1);
 assert.equal(links(words, {score: () => .57}, undefined, HARD_LINK_THRESHOLD).length, 0);
 assert.equal(formatScore(HARD_LINK_THRESHOLD), '60,0 %');
 assert.equal(links(words, {score: () => HARD_LINK_THRESHOLD}, undefined, HARD_LINK_THRESHOLD).length, 1);
});

function assertPuzzleRoute(route, start, end, threshold, limit, version = SCORING_VERSION) {
 const pair = `${start} → ${end}`;
 assert.equal(route[0], start, pair);
 assert.equal(route.at(-1), end, pair);
 assert.equal(new Set(route.map(word => lexicon.canonical(word, version))).size, route.length, pair);
 assert.ok(route.length >= 3 && route.length <= limit + 2, pair);
 assert.ok(route.every(word => lexicon.has(word, version) && /^[a-zäöüß]{3,24}$/.test(word)), pair);
 for (let i = 1; i < route.length; i++) {
  assert.ok(lexicon.score(route[i - 1], route[i], version) >= threshold, pair);
 }
}

test('Archive and practice puzzles have a playable Hardmode solution', () => {
 for (const [a, b] of PAIRS) {
  assertPuzzleRoute(practiceRoute(a, b, true), a, b, HARD_LINK_THRESHOLD, HARD_ATTEMPT_LIMIT);
  for (const previousRules of [false, true]) {
   const route = hardLegacyRoute(a, b, previousRules);
   const threshold = previousRules ? PREVIOUS_HARD_LINK_THRESHOLD : HARD_LINK_THRESHOLD;
   assertPuzzleRoute(route, a, b, threshold, HARD_ATTEMPT_LIMIT, PREVIOUS_SCORING_VERSION);
   assert.deepEqual(hardLegacyRoute(b, a, previousRules), [...route].reverse());
  }
 }
});

test('Generated daily catalog uses unique, distant pairs with playable solutions in both difficulties', () => {
 const pairKey = (a, b) => [a, b].sort().join('|');
 const seen = new Set(PAIRS.map(([a, b]) => pairKey(a, b)));
 const recent = [];
 for (const [index,route] of [...DAILY_ROUTES, ...EXTRA_ROUTES].entries()) {
  const a = route[0], b = route.at(-1);
  const key = pairKey(a, b);
  assert.ok(!seen.has(key), key);
  assert.ok(!recent.some(pair => pair.includes(a) || pair.includes(b)), key);
  seen.add(key);
  recent.push([a, b]);
  if (recent.length > 7) recent.shift();
  assert.ok(route.length >= 4 && route.length <= 6, key);
  assert.equal(new Set(route.map(word => lexicon.canonical(word))).size, route.length, key);
  assert.ok(route.every(word => lexicon.has(word)), key);
  assert.ok(lexicon.score(a, b) < MAX_ENDPOINT_SIMILARITY, key);
  assert.ok(route.length <= HARD_ATTEMPT_LIMIT + 2, key);
  if (index >= DAILY_ROUTES.length) {
   assertPuzzleRoute(route, a, b, HARD_LINK_THRESHOLD, HARD_ATTEMPT_LIMIT, SUPPLEMENT_VERSION);
   assertPuzzleRoute(route, a, b, HARD_LINK_THRESHOLD, HARD_ATTEMPT_LIMIT);
   const board = [a, b, ...route.slice(1,-1)];
   // The schedule was built without shortcuts under v8. Newer rules
   // may shorten a solution, but hints must skip any redundant words.
   assert.equal(boardPath(board, links(board,lexicon,VOCABULARY_VERSION)).length, route.length, key);
   const hint = puzzleReference(route, lexicon, SCORING_VERSION, LINK_THRESHOLD);
   assert.ok(hint && hint.route.length <= route.length, key);
   const hintBoard = [a,b,...hint.route.slice(1,-1)];
   assert.equal(boardPath(hintBoard, links(hintBoard,lexicon)).length, hint.route.length, key);
   continue;
  }
  for (let i = 1; i < route.length; i++) {
   assert.ok(lexicon.score(route[i - 1], route[i], PREVIOUS_SCORING_VERSION) >= PREVIOUS_HARD_LINK_THRESHOLD, key);
  }
  const board = [a, b, ...route.slice(1, -1)];
  assert.equal(boardPath(board, links(board, lexicon, PREVIOUS_SCORING_VERSION)).length, route.length, key);
 }
});

test('Daily schedule preserves archive dates and advances through the generated catalog', () => {
 const start = Date.parse(DAILY_START + 'T00:00:00Z');
 const dayKey = offset => new Date(start + offset * 86400000).toISOString().slice(0, 10);
 assert.equal(dailyRoute(dayKey(-1)), null);
 assert.equal(dailyRoute(dayKey(-1), true), null);
 assert.deepEqual(dailyPair(dayKey(-1)), legacyDailyPair(dayKey(-1)));
 for (let i = 0; i < DAILY_ROUTES.length; i++) {
  const route = dayKey(i) === '2026-12-24' ? specialFor(dayKey(i)).route : DAILY_ROUTES[i];
  assert.deepEqual(dailyRoute(dayKey(i), false, PREVIOUS_SCORING_VERSION), route);
  assert.deepEqual(dailyPair(dayKey(i)), [route[0], route.at(-1)]);
  assertPuzzleRoute(dailyRoute(dayKey(i)), route[0], route.at(-1), LINK_THRESHOLD, 48);
  assertPuzzleRoute(dailyRoute(dayKey(i), true), route[0], route.at(-1), HARD_LINK_THRESHOLD, HARD_ATTEMPT_LIMIT);
 }
 assert.equal(DAILY_COUNT, 8192);
 assert.deepEqual(dailyRoute(dayKey(DAILY_ROUTES.length)), EXTRA_ROUTES[0]);
 assert.deepEqual(dailyRoute('2025-12-31'), EXTRA_ROUTES.at(-1));
 assert.equal(dailyRoute('2026-01-01'), null);
 assert.equal(dailyRoute('2019-12-31'), null);
 const archived = new Set();
 for (let day = Date.parse(ARCHIVE_START); day < Date.parse('2026-01-01'); day += 86400000) {
  const key = new Date(day).toISOString().slice(0,10);
  const route = dailyRoute(key);
  assert.deepEqual(dailyPair(key), [route[0], route.at(-1)]);
  assert.deepEqual(dailyRoute(key, true), route);
  archived.add(dailyPair(key).sort().join('|'));
 }
 assert.equal(archived.size, 2192);
 assert.deepEqual(dailyRoute(dayKey(DAILY_COUNT)), dailyRoute(dayKey(0)));
 assert.deepEqual(dailyRoute(dayKey(DAILY_COUNT), true), dailyRoute(dayKey(0), true));
});

test('Christmas Eve overrides one calendar date, with ordinary solutions in both modes', () => {
 const date = '2026-12-24';
 assert.deepEqual(dailyPair(date), ['brathering', 'sahne']);
 assert.deepEqual(dailyPair('2026-12-23'), ['schiff', 'telefon']);
 assert.deepEqual(dailyPair('2026-12-25'), ['angst', 'urlaub']);
 for (const other of [null, '2026-12-23', '2026-12-25', '2027-12-24']) assert.equal(specialFor(other), null);
 const puzzle = specialFor(date);
 const model = puzzle.lexicon(lexicon);
 for (const hard of [false, true]) {
  const threshold = hard ? HARD_LINK_THRESHOLD : LINK_THRESHOLD;
  const route = dailyRoute(date, hard);
  assert.ok(route.every(word => lexicon.has(word)));
  const reference = puzzleReference(route, model, puzzle.referenceVersion, threshold);
  assert.ok(reference);
  assert.equal(puzzle.prize(reference.route), null);
  assert.equal(boardPath(dailyPair(date), links(dailyPair(date), model, SCORING_VERSION, threshold)).length, 0);
 }
});

test('The secret phrase forms one perfect bridge, preserving the literal prize on reload', () => {
 const date = '2026-12-24';
 const puzzle = specialFor(date);
 const model = puzzle.lexicon(lexicon);
 const guess = puzzle.guess('  BRATHERING   insane ');
 assert.equal(guess, 'Brathering Insane');
 assert.equal(puzzle.guess('Brathering'), null);
 assert.equal(puzzle.guess('Brathering Insane!'), null);
 assert.equal(puzzle.guess('ein anderes'), null);
 assert.ok(model.has(guess) && !lexicon.has(guess));
 assert.equal(model.score(guess, 'wald'), null);
 assert.equal(model.score('hering', 'sahne'), lexicon.score('hering','sahne'));
 for (const threshold of [LINK_THRESHOLD, HARD_LINK_THRESHOLD]) {
  for (const previous of [[], ['wald']]) {
   const words = [...dailyPair(date), ...previous, guess];
   const restored = JSON.parse(JSON.stringify(words));
   assert.ok(restored.every(word => model.has(word)));
   const edges = links(restored, model, SCORING_VERSION, threshold);
   const path = boardPath(restored, edges);
   assert.deepEqual(path, [0, words.length - 1, 1]);
   assert.equal(averagePathStrength(path, edges), 1);
   assert.equal(puzzle.prize(path.map(i => restored[i])), '037125639474');
  }
 }
 assert.equal(puzzle.prize(['brathering', 'soße', 'sahne']), null);
});

test('Christmas accepts the standalone short bridge in both modes', () => {
 const date = '2026-12-24';
 const puzzle = specialFor(date);
 const model = puzzle.lexicon(lexicon);
 assert.equal(puzzle.guess('  IN '), 'in');
 assert.equal(puzzle.guess('in!'), null);
 assert.equal(puzzle.guess('im'), null);
 assert.equal(puzzle.guess('insane'), null);
 const words = [...dailyPair(date), 'wald', puzzle.guess('in')];
 assert.ok(model.has('in'));
 assert.equal(model.canonical('in'), 'in');
 for (const threshold of [LINK_THRESHOLD, HARD_LINK_THRESHOLD]) {
  const edges = links(words, model, SCORING_VERSION, threshold);
  const path = boardPath(words, edges);
  assert.deepEqual(path, [0, 3, 1]);
  assert.equal(averagePathStrength(path, edges), 1);
  assert.equal(puzzle.prize(path.map(i => words[i])), '037125639474');
 }
});

test('Unplayed archive dates skip today, past saves and the repeating practice interval', () => {
 assert.equal(unplayedDaily('2020-01-01', () => false), null);
 assert.equal(unplayedDaily('2020-01-02', () => false), '2020-01-01');
 assert.equal(unplayedDaily('2026-11-22', key => key !== '2026-11-21', () => 0), '2026-11-21');
 assert.equal(unplayedDaily('2026-11-21', key => key < '2026-01-01'), null);
});
