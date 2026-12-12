import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {getDictionaryConverter,DICTIONARY_REVISION,keyForLemma} from '../src/krdict.js';
import {contextSenses} from '../src/context-ranker.js';
import {labelMatch} from './synonym-score.mjs';

const convert=await getDictionaryConverter();
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const bank=new Map();
function lookup(lemma){
 if(!bank.has(lemma)){
  const dir='public/krdict/'+DICTIONARY_REVISION+'/shards/';
  const get=type=>read(dir+type+'/'+keyForLemma(lemma)+'.json')[lemma];
  bank.set(lemma,contextSenses(get('core'),get('tr/zh'),convert));
 }
 return bank.get(lemma);
}
function summarize(rows){
 const tally={total:rows.length,exact:0,synonym:0,other:0,unresolved:0,missing:0};
 for(const {lemma,accepted,output} of rows)tally[labelMatch(lookup(lemma),accepted,output)]++;
 return {...tally,exactOrSynonym:tally.exact+tally.synonym};
}
const report={revision:DICTIONARY_REVISION};
const contrasts=read('benchmark/results/contrasts.json');
const cases=readFileSync('benchmark/lyric-contrasts.tsv','utf8').trimEnd().split(/\r?\n/).slice(1).map(l=>l.split('\t'));
for(const mode of ['ko','zh','swapped']){
 report[mode]=summarize(contrasts.rows.map((r,i)=>{
  assert.equal(r.lemma,cases[i][0]);
  return {lemma:r.lemma,accepted:cases[i][3].split('|'),output:r[mode].gloss};
 }));
 assert.equal(report[mode].exact,contrasts.summary[mode].hits);
}
// The older data set historically used substring checks. Report a stricter
// reading alongside it, including unlocated targets in the denominator.
const fixed=new Map(['cases','holdout','unseen'].flatMap(n=>read('benchmark/sense-'+n+'.json').map(r=>[r.id,r])));
report.pipeline=summarize(read('benchmark/results/pipeline-coverage.json').rows.map(r=>{
 const {lemma,acceptedContains}=fixed.get(r.id);
 return {lemma,accepted:acceptedContains,output:r.gloss};
}));
assert.equal(report.pipeline.total,188);
console.log(report);
writeFileSync('benchmark/results/synonyms.json',JSON.stringify(report,null,2));
