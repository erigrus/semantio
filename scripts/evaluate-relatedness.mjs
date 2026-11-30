import {readFile} from 'node:fs/promises';
import {loadLexicon, SCORING_VERSION, SUPPLEMENT_VERSION, DICTIONARY_VERSION, LINK_THRESHOLD} from '../engine.js';

const lexicon = await loadLexicon(undefined, async path => {
  const bytes = await readFile(new URL('../'+path.split('?')[0], import.meta.url));
  return {ok:true, json:async()=>JSON.parse(bytes), arrayBuffer:async()=>Uint8Array.from(bytes).buffer};
});
const input = await readFile(process.argv[2], 'utf8');
const rows = input.trim().split(/\r?\n/).slice(1).map(line => line.split('\t'));
function ranks(values) {
  const sorted = values.map((v,i)=>({v,i})).sort((a,b)=>a.v-b.v);
  const result = [];
  for (let i=0;i<sorted.length;) {
    let end=i+1;
    while (end<sorted.length && sorted[end].v===sorted[i].v) end++;
    for (let j=i;j<end;j++) result[sorted[j].i]=(i+end-1)/2;
    i=end;
  }
  return result;
}
for (const version of [DICTIONARY_VERSION,SUPPLEMENT_VERSION,SCORING_VERSION]) {
  const data = rows.map(([a,b,rating])=>[lexicon.score(a,b,version),Number(rating)]).filter(([score])=>score!==null);
  const [x,y] = [0,1].map(k=>ranks(data.map(row=>row[k])));
  const mid=(data.length-1)/2;
  const cross=x.reduce((s,v,i)=>s+(v-mid)*(y[i]-mid),0);
  const variance = a=>a.reduce((s,v)=>s+(v-mid)**2,0);
  const balanced = (subset,t) => [true,false].reduce((sum,label)=>{
    const group=subset.filter(([,rating])=>(rating>=5)===label);
    return sum+group.filter(([s])=>(s>=t)===label).length/group.length/2;
  },0);
  const train=data.filter((_,i)=>i%2===0), test=data.filter((_,i)=>i%2===1);
  const candidates=Array.from({length:41},(_,i)=>(30+i)/100);
  const best=candidates.reduce((a,b)=>balanced(train,a)>=balanced(train,b)?a:b);
  const linksAt = threshold => ({
    expected: data.filter(([score,rating])=>score>=threshold&&rating>=5).length,
    unexpected: data.filter(([score,rating])=>score>=threshold&&rating<5).length,
  });
  console.log({version,covered:data.length,total:rows.length,spearman:cross/Math.sqrt(variance(x)*variance(y)),
    at30Percent:linksAt(.30),atNormalThreshold:linksAt(LINK_THRESHOLD),
    heldOutBalancedAccuracy:balanced(test,LINK_THRESHOLD),fittedThreshold:best,heldOutAtFitted:balanced(test,best)});
}
