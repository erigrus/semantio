import {loadLexicon, MODEL_VERSION, usesDictionary, SCORING_VERSION, SUPPLEMENT_VERSION, LEGACY_SCORING_VERSION, LINK_THRESHOLD, HARD_LINK_THRESHOLD, PREVIOUS_HARD_LINK_THRESHOLD, HARD_ATTEMPT_LIMIT, REFERENCE_PUZZLE_POINTS, POINTS_PER_WORD, POINTS_VERSION, referenceWeights, puzzlePoints, puzzleReference, referencePuzzlePoints, averagePathStrength, formatPuzzlePoints, formatScore, normalize, links, boardPath, dateKey, PAIRS} from './engine.js?v=21';
import {ARCHIVE_START, extendedDaily, unplayedDaily, dailyPair, dailyRoute, practiceRoute, hardLegacyRoute} from './daily-puzzles.js?v=14';
import {specialFor, showEncore} from './christmas.js?v=3';
import {WordGraph} from './word-graph.js?v=5';
import {STORAGE_PREFIX,migrateStorage,readStorage,writeStorage} from './storage.js?v=5';
import {watchForUpdates} from './updates.js';
const $=id=>document.getElementById(id);
const REFERENCE_POINTS_START = '2026-11-29';
let baseLexicon, lexicon, special, state, mode='daily', selected=null, edges=[], winning=[], saveAvailable=true;
let scoreReference = null;
migrateStorage();
const read=readStorage;
function write(key,value){if(!writeStorage(key,value))saveAvailable=false;}
const preferences=read('semantio:settings',{});
let hardMode=preferences.hardMode===true;
const selectionInstructions=$('selection-body').innerHTML;
document.body.classList.toggle('dark',!!preferences.dark);
let today=dateKey(),activeDate=today;
function feedback(text,error=false){$('feedback').textContent=text;$('feedback').classList.toggle('error',error);}

function title(word){return word === 'in' ? word : word.charAt(0).toLocaleUpperCase('de-DE')+word.slice(1);}
const gamePrefix=STORAGE_PREFIX+MODEL_VERSION+':';
const currentThreshold = () => hardMode ? (state?.hardThreshold ?? HARD_LINK_THRESHOLD) : LINK_THRESHOLD;
const attemptLimit = () => hardMode ? HARD_ATTEMPT_LIMIT : 48;
const roundPrefix = () => gamePrefix + (hardMode ? 'hard:' : '');
const roundKey = () => roundPrefix() + (mode === 'daily' ? activeDate : 'practice');
const usesReferencePoints = () => state?.pointsVersion >= 3;
function save(){write(roundKey(),state);}
function fresh(pair){return {words:[...pair],rulesVersion:SCORING_VERSION,finished:false,won:false,hints:0,recorded:false};}
function validState(value,pair){return value&&Array.isArray(value.words)&&value.words.length>=2&&value.words.length<=attemptLimit()+2&&value.words.every(w=>typeof w==='string'&&lexicon.has(w))&&new Set(value.words).size===value.words.length&&(!pair||(value.words[0]===pair[0]&&value.words[1]===pair[1]));}
function start(nextMode,newGame=false){
 mode=nextMode;selected=null;
 document.querySelector('dialog.encore')?.close();
 special = mode === 'daily' ? specialFor(activeDate) : null;
 lexicon = special ? special.lexicon(baseLexicon) : baseLexicon;
 const pair=mode==='daily'?dailyPair(activeDate):PAIRS[Math.floor(Math.random()*PAIRS.length)];
 const previous=read(roundKey(),null);
 const restoring = !newGame && validState(previous,mode==='daily'?pair:null);
 state = restoring ? previous : fresh(pair);
 const hadReference = state.pointsVersion >= 2;
 const keepRules = restoring && state.finished && state.recorded;
 state.rulesVersion = keepRules
  ? (state.rulesVersion ?? LEGACY_SCORING_VERSION)
  : SCORING_VERSION;
 const useReference = mode === 'daily' ? activeDate >= REFERENCE_POINTS_START || extendedDaily(activeDate) : hadReference || !restoring;
 // Keep published scores reproducible when a finished round is reopened.
 const referenceVersion = keepRules && state.pointsVersion !== POINTS_VERSION ? 3 : POINTS_VERSION;
 state.pointsVersion = useReference ? referenceVersion : 1;
 if (hardMode) {
  // Rounds with guesses keep the threshold they started with.
  state.hardThreshold = state.words.length > 2 && state.hardThreshold !== HARD_LINK_THRESHOLD
   ? PREVIOUS_HARD_LINK_THRESHOLD
   : HARD_LINK_THRESHOLD;
 }
 // Use one published reference even for rounds solved with older matching.
 const referenceRules = special?.referenceVersion ?? SUPPLEMENT_VERSION;
 scoreReference = usesReferencePoints()
  ? puzzleReference(solutionRoute(referenceRules), lexicon, referenceRules, currentThreshold())
  : null;
 if (usesReferencePoints() && !scoreReference) throw new Error('Ungültiger Referenzweg');
 wordGraph.reset();
 $('daily').classList.toggle('active',mode==='daily');$('practice').classList.toggle('active',mode==='practice');
 $('difficulty').setAttribute('aria-pressed', String(hardMode));
 const puzzleLabel = special?.label ?? (mode === 'daily' ? 'TAGESRÄTSEL' : 'ÜBUNGSMODUS');
 $('puzzle-label').textContent=hardMode?`${puzzleLabel} · HARDMODE`:puzzleLabel;
 $('word-count-label').textContent=hardMode?'Versuche':'Wörter auf dem Brett';
 $('selection-title').textContent='So geht’s';
 $('selection-body').innerHTML=selectionInstructions;
 const thresholdLabel=Math.round(currentThreshold()*100)+' %';
 $('match-threshold').textContent=thresholdLabel;
 $('legend-threshold').textContent=`Ab ${thresholdLabel} verbunden`;
 $('puzzle-date').textContent=mode==='daily'?new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'long',year:'numeric'}).format(new Date(activeDate+'T12:00:00')):'Platz für neue Gedanken';
 $('start-word').textContent=title(state.words[0]);$('end-word').textContent=title(state.words[1]);
 $('new-practice').hidden=mode!=='practice';$('result').hidden=true;
 $('word').value='';
 feedback(hardMode?`Hardmode · ${HARD_ATTEMPT_LIMIT} Versuche · Ohne Hinweise`:'3–24 Buchstaben · Umlaute sind willkommen');
 render();
}
const wordGraph=new WordGraph($('graph'),{onSelect:select,formatScore});
function select(index){selected=index;wordGraph.select(index);$('selection-title').textContent=title(state.words[index]);
 const related=state.words.map((w,i)=>({word:w,id:i,...lexicon.relation(w,state.words[index],state.rulesVersion)})).filter(x=>x.id!==index).sort((a,b)=>(b.score ?? -1)-(a.score ?? -1));
 const ul=document.createElement('ul');ul.className='score-list';
 for(const item of related){const li=document.createElement('li'),label=document.createElement('span'),score=document.createElement('b');label.textContent=title(item.word);const reason=document.createElement('small');reason.className='relation-reason';reason.textContent=item.label;label.append(reason);score.textContent=formatScore(item.score);li.classList.toggle('is-linked',item.score>=currentThreshold());li.append(label,score);ul.append(li);}
 $('selection-body').replaceChildren(ul);
}
function record(){
 if(state.recorded||!state.finished)return;
 const stats=read(roundPrefix()+'stats',{games:0,wins:0,best:null,daily:[]});stats.games++;if(state.won){stats.wins++;const n=winning.length-2;stats.best=stats.best===null?n:Math.min(stats.best,n);if(mode==='daily'&&!stats.daily.includes(activeDate))stats.daily.push(activeDate);}write(roundPrefix()+'stats',stats);state.recorded=true;
}
function render(){
 edges=links(state.words,lexicon,state.rulesVersion,currentThreshold());
 winning=boardPath(state.words,edges);
 const attempts=state.words.length-2;
 state.won=winning.length>0;
 state.finished=state.won||attempts>=attemptLimit();
 wordGraph.update({words:state.words,edges,winning,selected});
 const used=hardMode?attempts:state.words.length;
 const limit=hardMode?attemptLimit():attemptLimit()+2;
 $('word-count').textContent=`${used} / ${limit}`;
 $('progress').style.width=(used/limit*100)+'%';
 $('added-count').textContent=hardMode?`${attemptLimit()-attempts} Versuche übrig`:`${attempts} Wörter ergänzt`;
 $('word').disabled=state.finished;
 $('add').disabled=state.finished;
 $('clue').hidden=hardMode||mode!=='daily'||state.finished;
 $('board-caption').hidden=state.words.length>2;$('board-status').lastChild.textContent=state.won?' VERBINDUNG GEFUNDEN':' DEIN WORTNETZ';
 if(state.finished){record();showResult();}else $('result').hidden=true;
 save();
}
function solutionResult() {
 const attempts = state.words.length - 2;
 const attemptsLabel = `${attempts} ${attempts === 1 ? 'Versuch' : 'Versuche'}`;
 if (!state.won) return {pointsLabel:formatPuzzlePoints(0), attemptsLabel};
 const intermediateWords = winning.length - 2;
 const intermediateWordsLabel = `${intermediateWords} ${intermediateWords === 1 ? 'Zwischenwort' : 'Zwischenwörter'}`;
 const strength = averagePathStrength(winning, edges);
 const strengthLabel = `Ø ${formatScore(strength)} Verbindungsstärke`;
 const prize = special?.prize(winning.map(i => state.words[i]));
 const points = scoreReference
   ? referencePuzzlePoints(intermediateWords, attempts, strength, scoreReference, state.pointsVersion)
   : puzzlePoints(intermediateWords, attempts, strength);
 return {
  pointsLabel: prize ?? formatPuzzlePoints(points),
  prize,
  intermediateWordsLabel,
  attemptsLabel,
  strengthLabel,
  summary: `${intermediateWordsLabel} im kürzesten Weg · ${attemptsLabel} · ${strengthLabel}`,
 };
}

function solutionRoute(version = state.rulesVersion) {
 const hardRoute = hardMode && (usesDictionary(version) || currentThreshold() === HARD_LINK_THRESHOLD);
 const scheduledRoute = mode === 'daily' ? dailyRoute(activeDate, hardRoute, version) : null;
 if (scheduledRoute) return scheduledRoute;
 const [start,end] = state.words;
 if (usesDictionary(version)) return practiceRoute(start,end,hardMode);
 return hardMode ? hardLegacyRoute(start,end,!hardRoute) : lexicon.route(start,end,version);
}

function hintRoute() {
 const route = scoreReference?.route ?? solutionRoute();
 // New associations can shorten the published path. Drop redundant
 // hints without moving the scoring reference for existing puzzles.
 return puzzleReference(route, lexicon, state.rulesVersion, currentThreshold())?.route ?? route;
}

function showResult() {
 const result = $('result');
 const heading = document.createElement('h3');
 const detail = document.createElement('p');
 const button = document.createElement('button');
 button.className = 'primary';
 const {pointsLabel, prize, summary} = solutionResult();
 const score = document.createElement('p');
 score.className = 'puzzle-points';
 score.textContent = `${pointsLabel} Punkte`;

 if (state.won) {
  heading.textContent = prize ? special.greeting : 'Verbunden. Gut gedacht!';
  detail.textContent = `${summary}. ${state.hints ? 'Mit Hinweis.' : 'Ohne Hinweis.'}`;
  button.textContent = 'Ergebnis teilen ↗';
  button.onclick = share;
  result.replaceChildren(heading, score, detail, button);
  if (prize) {
   const replay = document.createElement('button');
   replay.className = 'text-button';
   replay.textContent = 'Zugabe! ↻';
   replay.onclick = showEncore;
   result.append(replay);
  }
 } else {
  heading.textContent = hardMode ? 'Keine Versuche mehr' : '50 Wörter – ein Netz voller Ideen.';
  detail.textContent = hardMode
   ? `Nach ${HARD_ATTEMPT_LIMIT} Versuchen sind die beiden Wörter noch nicht verbunden.`
   : 'Die beiden Seiten sind noch getrennt. Entdecke eine mögliche Kette oder versuche ein Übungsrätsel.';
  button.textContent = 'Mögliche Verbindung ansehen';
  const route = hintRoute();
  button.onclick = () => feedback(route.map(title).join(' → '));
  result.replaceChildren(heading);
  if (usesReferencePoints()) result.append(score);
  result.append(detail);
  if (route.length) result.append(button);
  if (usesReferencePoints()) {
   const shareResult = document.createElement('button');
   shareResult.className = 'text-button';
   shareResult.textContent = 'Ergebnis teilen ↗';
   shareResult.onclick = share;
   result.append(shareResult);
  }
 }
 if (mode === 'daily') {
  const next = unplayedDaily(today, key => key === activeDate || read(roundPrefix() + key, null));
  if (next) {
   const archive = document.createElement('button');
   archive.className = 'text-button';
   archive.id = 'next-archive';
   archive.textContent = 'Ungespieltes Archivrätsel öffnen ↗';
   archive.onclick = () => {activeDate = next; start('daily');};
   result.append(archive);
  }
 }
 result.hidden = false;
}

async function share() {
 const route = winning.map(i => title(state.words[i])).join(' → ');
 const {pointsLabel, intermediateWordsLabel, attemptsLabel, strengthLabel} = solutionResult();
 const difficulty = hardMode ? `Hardmode (${Math.round(currentThreshold()*100)} %)` : 'Normalmodus';
 const matchingVersion = state.rulesVersion.match(/-v(\d+)$/)?.[1];
 const text = [
  `Semantio · ${mode === 'daily' ? activeDate : 'Übung'} · ${difficulty} · Punkteformel v${state.pointsVersion ?? 1}${matchingVersion ? ` · Wortabgleich v${matchingVersion}` : ''}`,
  `🔵 ${title(state.words[0])} ↔ ${title(state.words[1])} 🔴`,
  `${pointsLabel} Punkte · ${intermediateWordsLabel ?? 'Rätsel ungelöst'} · ${attemptsLabel} · ${state.hints ? 'mit Hinweis' : 'ohne Hinweis'}`,
  ...(strengthLabel ? [strengthLabel] : []),
  ...(preferences.sharePath && state.won ? [route] : []),
  new URL('./', location.href).href,
 ].join('\n');
 try{if(navigator.share&&navigator.canShare?.({text}))await navigator.share({text});else{await navigator.clipboard.writeText(text);feedback('Dein Ergebnis wurde kopiert.');}}catch(e){if(e.name==='AbortError')return;openModal('<h2>Dein Ergebnis</h2><p>Kopiere diesen Text zum Teilen:</p><textarea id="share-text" rows="6" style="width:100%;padding:12px"></textarea>');$('share-text').value=text;$('share-text').select();}}
$('word-form').addEventListener('submit',e=>{e.preventDefault();if(!lexicon||state.finished)return;const egg = special?.guess($('word').value);
 const w = egg ?? normalize($('word').value);
 if(!egg && !/^[a-zäöüß]{3,24}$/.test(w)){feedback('Bitte ein deutsches Wort mit 3–24 Buchstaben eingeben.',true);return;}
 const existing=state.words.find(word=>lexicon.canonical(word)===lexicon.canonical(w));
 if(existing){feedback(existing===w?'Dieses Wort ist schon auf dem Brett.':`Diese Wortform gehört zu „${title(existing)}“, das schon auf dem Brett liegt. Gleiche Grundform.`,true);return;}
 if(!lexicon.has(w)){feedback('Dieses Wort ist noch nicht verfügbar. Versuche ein anderes Wort oder seine Grundform.',true);return;}
 state.words.push(w);$('word').value='';selected=state.words.length-1;render();select(selected);
 if (state.won) {
  const {pointsLabel, prize} = solutionResult();
  feedback(`Rätsel gelöst. Du hast ${pointsLabel} Punkte erreicht.`);
  if (prize) showEncore();
  return;
 }
 const related=state.words.slice(0,-1).map(word=>({word,...lexicon.relation(w,word,state.rulesVersion)})).sort((a,b)=>(b.score ?? -1)-(a.score ?? -1)),best=related[0];
 feedback(state.finished?'Keine Versuche mehr.':best?.score>=currentThreshold()?`Verbunden mit „${title(best.word)}“ · ${best.label}`:best?.score==null?'Keine Bewertung für diese Wortpaare verfügbar.':`Noch keine Verbindung. Nächste Nähe: „${title(best.word)}“ (${formatScore(best.score)}).`);
 if(!state.finished)$('word').focus();
});
function openModal(html){$('modal-content').innerHTML=html;if(!$('modal').open)$('modal').showModal();}
$('close-modal').onclick=()=>$('modal').close();$('modal').addEventListener('click',e=>{if(e.target===$('modal')){const r=$('modal').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('modal').close();}});
$('daily').onclick=()=>{if(lexicon){activeDate=today;start('daily');}};$('practice').onclick=()=>lexicon&&start('practice');$('new-practice').onclick=()=>start('practice',true);
$('arrange').onclick=()=>{if(state)wordGraph.shuffle();};
$('difficulty').onclick=()=>{
 if (!lexicon) return;
 hardMode=!hardMode;
 preferences.hardMode=hardMode;
 write(STORAGE_PREFIX+'settings',preferences);
 start(mode);
};
function pointsHelp() {
 if (!usesReferencePoints()) {
  return `Von ${formatPuzzlePoints(REFERENCE_PUZZLE_POINTS)} Punkten gehen für jedes Zwischenwort und jeden Versuch je ${POINTS_PER_WORD} Punkte ab. Die durchschnittliche Verbindungsstärke bringt bis zu ${POINTS_PER_WORD-1} Bonuspunkte.`;
 }
 const {intermediate, attempt, maxBonus} = referenceWeights(state.pointsVersion);
 return `Der Referenzweg ist ${formatPuzzlePoints(REFERENCE_PUZZLE_POINTS)} Punkte wert. Ein gespartes Zwischenwort bringt ${intermediate} Punkte, ein gesparter Versuch ${attempt}. Ein Zwischenwort zählt also so viel wie ${intermediate / attempt} Versuche. Die Verbindungsstärke kann innerhalb derselben Stufe bis zu ${maxBonus} Punkte Unterschied machen. Wer die Referenz übertrifft, kann über ${formatPuzzlePoints(REFERENCE_PUZZLE_POINTS)} Punkte erreichen. Vergleicht die Punktzahl bei gleichem Rätsel, Modus, Hinweisstatus und gleichen Regelversionen. Gleiche Punkte bedeuten Gleichstand.`;
}
$('help').onclick=()=>openModal(`<h2>Wörter verbinden. Gedanken folgen.</h2><p>Dein Ziel: Verbinde das blaue und das rote Wort durch eine Kette verwandter Bedeutungen.</p><div class="example-chain"><b>Startwort</b> → verwandtes Wort → … → <b>Zielwort</b></div><ol><li>Gib ein deutsches Wort ein. Es wird mit allen Wörtern auf dem Brett verglichen.</li><li>Ab ${Math.round(currentThreshold()*100)} % Verbindungsstärke entsteht eine Verbindung. Die stärksten Kanten und ein zusammenhängendes Gerüst bleiben sichtbar. So geht ein gültiger Weg auch in einem dichten Netz nicht verloren.</li><li>Sobald ein Weg von Blau nach Rot führt, hast du gewonnen. ${pointsHelp()} Bei gleich kurzen Lösungswegen zählt der mit der höchsten durchschnittlichen Verbindungsstärke.</li></ol><p>Im normalen Modus hast du Platz für 50 Wörter. Im Tagesrätsel kannst du von Anfang an einen Hinweis holen. Im Hardmode hast du ${HARD_ATTEMPT_LIMIT} Versuche. In neuen Hardmode-Runden verbinden sich Wörter ab ${Math.round(HARD_LINK_THRESHOLD*100)} %. Du spielst ohne Hinweise. Nach einer Niederlage kannst du einen möglichen Lösungsweg ansehen.</p><p>Die Verbindungsstärke berücksichtigt die Grundformen, Kontextnähe und Wörterbuchbelege. Bei „Spielplatz“ und „spielen“ zeigt das Spiel den belegten Wortbestandteil an. Auch direkte Begriffsbeziehungen zählen, etwa „Armbanduhr ist eine Uhr“. Einzahl, Mehrzahl und erkannte Beugungen werden gemeinsam betrachtet; dieselbe Grundform zählt nur einmal. Bei jedem Wort siehst du den Grund für seine Beziehungen. Der Prozentwert ist ein Spielwert, keine Wahrscheinlichkeit. Auch Gegenteile können durch ihren gemeinsamen Kontext verbunden sein.</p><button class="primary" id="understood">Los geht’s ↗</button>`);
$('modal').addEventListener('click',e=>{if(e.target.id==='understood'){$('modal').close();write('semantio:seenHelp',true);}});
$('stats').onclick=()=>{const s=read(roundPrefix()+'stats',{games:0,wins:0,best:null,daily:[]});openModal(`<h2>Deine Verbindungen${hardMode?' im Hardmode':''}</h2><div class="stat-grid"><div><strong>${Number(s.games)||0}</strong><span>Abgeschlossene Spiele</span></div><div><strong>${s.games?Math.round(s.wins/s.games*100):0}%</strong><span>Gewonnen</span></div><div><strong>${s.best??'–'}</strong><span>Wenigste Zwischenwörter</span></div></div><p>${s.daily.length} Tagesrätsel gelöst. Die Statistik und dein Fortschritt werden nur in diesem Browser gespeichert${saveAvailable?'.':' – der Browserspeicher ist derzeit nicht verfügbar.'}</p>`);};
$('settings').onclick=()=>{openModal(`<h2>Dein Spiel, dein Stil.</h2><label class="setting-row">Dunkler Modus<input id="dark-setting" type="checkbox" ${preferences.dark?'checked':''}></label><label class="setting-row">Lösungsweg beim Teilen zeigen<input id="share-setting" type="checkbox" ${preferences.sharePath?'checked':''}></label><p>Deine Einstellungen gelten nur für diesen Browser.</p><label class="setting-row">Tagesrätsel ab 2020<input id="archive-date" type="date" min="${ARCHIVE_START}" max="${today}" value="${activeDate}"></label><button class="text-button" id="archive-open">Rätsel öffnen ↗</button>`);
 $('dark-setting').onchange=e=>{preferences.dark=e.target.checked;document.body.classList.toggle('dark',preferences.dark);write('semantio:settings',preferences);};$('share-setting').onchange=e=>{preferences.sharePath=e.target.checked;write('semantio:settings',preferences);};$('archive-open').onclick=()=>{const value=$('archive-date').value;if(value&&value>=ARCHIVE_START&&value<=today){activeDate=value;start('daily');$('modal').close();}};
};
$('privacy').onclick=()=>openModal('<h2>Datenschutz</h2><p>Semantio benötigt kein Konto und setzt keine Analyse- oder Werbe-Cookies. Fortschritt, Statistik und Einstellungen liegen im lokalen Speicher deines Browsers. Du kannst sie über die Website-Daten deines Browsers löschen.</p><p>Die Seite wird von GitHub Pages bereitgestellt. Beim Aufruf verarbeitet GitHub technische Verbindungsdaten, darunter deine IP-Adresse. Die Schriftarten werden von Google Fonts geladen; dabei wird ebenfalls eine Verbindung zu Google hergestellt.</p><p>Beim Teilen wird erst auf deinen Klick die Teilen- oder Zwischenablagefunktion deines Geräts geöffnet. Es gibt keine Bestenliste oder Übermittlung deiner eingegebenen Wörter an einen Spielserver.</p><p><a href="https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener">GitHub-Datenschutzerklärung ↗</a></p>');
$('about').onclick=()=>openModal('<h2>Finde, was Wörter verbindet.</h2><p>Semantio ist ein eigenständiges deutsches Wortverbindungsspiel, inspiriert von <a href="https://linxicon.com" target="_blank" rel="noopener">Linxicon von Trainwreck Labs</a>. Dieses Projekt ist nicht mit dem Original verbunden.</p><p>Bedeutungsmodell: <a href="https://fasttext.cc/docs/en/crawl-vectors.html" target="_blank" rel="noopener">Meta fastText cc.de.300</a>, trainiert auf Common Crawl und Wikipedia. Das ist dieselbe öffentliche Modellbasis, die <a href="https://kontexto.de/blog/wie-funktioniert-fasttext/" target="_blank" rel="noopener">Kontexto</a> nennt. Semantio verwendet eine eigene Wortauswahl und Aufbereitung; die Werte sind nicht identisch mit Kontextos Rängen. Die Vektoren werden zentriert, um drei Hauptkomponenten bereinigt und für den Browser komprimiert. Vektordaten: <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.de" target="_blank" rel="noopener">CC BY-SA 3.0</a>, © Meta / fastText-Autoren. Wortlistenfilter: wordfreq (© Robyn Speer und Mitwirkende, CC BY-SA 4.0) und <a href="https://www.openthesaurus.de" target="_blank" rel="noopener">OpenThesaurus</a>, © Daniel Naber und Mitwirkende, CC BY-SA 4.0. Ergänzt werden Wörterbuch-Synonyme aus OpenThesaurus, Grundformen aus der deutschen Lemmaliste von Michal Boleslav Měchura (ODbL 1.0) und Wortfamilien aus DErivCELEX v2 der Universität Stuttgart (CC BY-SA 3.0). Die Auswertung gewichtet den Kontext der Grundformen und nutzt belegte Wortbestandteile, Begriffsbeziehungen und Hinweise aus Definitionen des <a href="https://de.wiktionary.org" target="_blank" rel="noopener">deutschen Wiktionarys</a> (Mitwirkende des Wiktionarys, CC BY-SA 4.0). Zusätzlich nutzt Semantio komprimierte deutsche Vektoren aus <a href="https://github.com/commonsense/conceptnet-numberbatch" target="_blank" rel="noopener">ConceptNet Numberbatch 19.08</a> von Luminoso Technologies, Inc. (<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" target="_blank" rel="noopener">CC BY-SA 4.0</a>). Die genauen Quellen und Änderungen stehen in der <a href="__SEMANTIO_REPOSITORY_URL__/blob/main/data/relationships/NOTICE.md" target="_blank" rel="noopener">Datendokumentation</a>.</p><p>Die Tagespaare werden automatisch zusammengestellt. Die Startwörter haben unter 10 % Verbindungsstärke und lassen sich über eine geprüfte Wortkette verbinden. Das Rätsel wechselt um Mitternacht in deiner lokalen Zeitzone.</p><p><a href="__SEMANTIO_REPOSITORY_URL__" target="_blank" rel="noopener">Quellcode & technische Dokumentation ↗</a></p>');
$('clue').onclick=()=>{if(!state||state.finished||hardMode||mode!=='daily')return;const route=hintRoute(),next=route.slice(1,-1).find(w=>!state.words.some(word=>lexicon.canonical(word)===lexicon.canonical(w)));if(next){state.hints++;save();feedback('Ein Wort auf einem möglichen Weg: '+title(next));$('word').value=next;$('word').focus();}else feedback('Alle Wörter eines möglichen Wegs sind vorhanden. Prüfe die Verbindungen.');};
function tick() {
 const now = new Date();
 const currentDate = dateKey(now);
 if (currentDate !== today) {
  const showingToday = mode === 'daily' && activeDate === today;
  today = currentDate;
  if (showingToday) {
   activeDate = today;
   if (lexicon) {
    $('word').value = '';
    start('daily');
   }
  }
 }
 const midnight = new Date(now);
 midnight.setHours(24, 0, 0, 0);
 const minutes = Math.ceil((midnight - now) / 60000);
 $('next-puzzle').textContent = `Nächstes Tagesrätsel in ${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
tick();
setInterval(tick, 30000);
document.addEventListener('visibilitychange', () => {
 if (!document.hidden) tick();
});
// Progress already lives in localStorage. Only the current tab's view and
// unfinished input should follow an automatic update.
const resumeKey = STORAGE_PREFIX + 'resumeUpdate';
function prepareUpdate() {
 if (!state) return true;
 const draft = $('word').value;
 if (!saveAvailable && (state.words.length > 2 || state.hints)) return false;
 try {
  sessionStorage.setItem(resumeKey, JSON.stringify({mode, hardMode, activeDate, today, draft}));
  return true;
 } catch {
  return !draft && mode === 'daily' && activeDate === today;
 }
}

function resumeAfterUpdate() {
 let view;
 try {
  view = JSON.parse(sessionStorage.getItem(resumeKey));
  sessionStorage.removeItem(resumeKey);
 } catch { return; }
 if (!view || typeof view.hardMode !== 'boolean') return;
 if (view.mode === 'daily') {
  if (view.activeDate === view.today && view.today !== today) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(view.activeDate) || view.activeDate < ARCHIVE_START || view.activeDate > today) return;
  activeDate = view.activeDate;
 } else if (view.mode !== 'practice') return;
 hardMode = view.hardMode;
 return view;
}

async function init() {
 try {
  baseLexicon = await loadLexicon((loaded,total) => feedback('Bedeutungskarte laden … ' + Math.round(loaded/total*100) + ' %'));
  $('difficulty').disabled = false;
  const view = resumeAfterUpdate();
  start(view?.mode ?? 'daily');
  if (typeof view?.draft === 'string' && !state.finished) $('word').value = view.draft;
  if (!read('semantio:seenHelp',false)) {
   write('semantio:seenHelp',true);
   $('help').click();
  }
 } catch (error) {
  feedback('Bedeutungskarte konnte nicht geladen werden. Bitte lade die Seite neu.',true);
  console.error(error);
 }
}
watchForUpdates(prepareUpdate);
init();
