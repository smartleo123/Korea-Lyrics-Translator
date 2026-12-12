import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {releasedShard} from './release-dictionary.mjs';
import {rankStanza} from './stanza-rank.mjs';
import {dictionaryGloss,DICTIONARY_BASE,keyForLemma,getDictionaryConverter} from '../src/krdict.js';
import {matchingSense} from '../src/word-details.js';

const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const panel=read('stanza-cases.json');
const exposed=new Set(['sense-cases.json','sense-holdout.json','sense-unseen.json'].flatMap(read).map(x=>x.lemma));
const convert=await getDictionaryConverter();
const {analyze,name}=await loadBenchmarkAnalyzer();
const rows=[];
for(const [lemma,expected,target,before,after,context] of panel){
 assert.ok(!exposed.has(lemma),'Repeated diagnostic lemma '+lemma);
 const key=keyForLemma(lemma);
 const get=async base=>(await (await releasedShard(base+key+'.json')).json())[lemma];
 const tr=await get(DICTIONARY_BASE),core=await get(DICTIONARY_BASE.replace('/tr/zh/','/core/'));
 assert.ok(core.some(e=>e.s.some((_,i)=>e.i+'-'+(i+1)===expected)));
 const baseline=dictionaryGloss(tr,convert,context);
 const rank=lines=>rankStanza({core,tr,convert,lemma,lines,at:1,analyze,context,baseline});
 const candidate=rank([before,target,after]);
 const other=panel.find(row=>row[0]===lemma&&row[1]!==expected);
 const distractor=rank([other[3],target,other[4]]);
 const id=gloss=>matchingSense(core,tr,gloss,convert)?.id||null;
 rows.push({lemma,expected,baseline:id(baseline),candidate:id(candidate),distractor:id(distractor)});
}
const score=key=>rows.filter(row=>row[key]===row.expected).length;
const summary={analyzer:name,enabled:false,total:rows.length,lemmas:new Set(rows.map(r=>r.lemma)).size,
 baseline:score('baseline'),candidate:score('candidate'),distractor:score('distractor'),
 improved:rows.filter(r=>r.baseline!==r.expected&&r.candidate===r.expected).length,
 regressed:rows.filter(r=>r.baseline===r.expected&&r.candidate!==r.expected).length,
 metric:'Authored examples with supplied lemma and Chinese context, exact KRDICT sense ID. No human adjudication.'};
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/stanza.json',JSON.stringify({summary,rows},null,2));
console.log(summary);
