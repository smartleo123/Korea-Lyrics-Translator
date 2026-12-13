// Contrast a hidden, unique Chinese translation with the remaining labels.
// A word's own dictionary entries may not testify to an alias relationship.
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {getDictionaryConverter,DICTIONARY_REVISION} from '../src/krdict.js';
import {contextSenses} from '../src/context-ranker.js';
import {splitLemma} from './rank-training.mjs';
import {phraseEvidence} from '../src/sense-selection.js';
import {decodeAliases,synonymDecision} from '../src/semantic-model.js';

const read=p=>JSON.parse(readFileSync(p,'utf8'));
const base='public/krdict/'+DICTIONARY_REVISION+'/';
const aliases=decodeAliases(read(base+'aliases-v1.json'),DICTIONARY_REVISION);
const convert=await getDictionaryConverter();
const split=process.argv.includes('--dev')?'validation':'test';
const report={split,total:0,recognized:0,correct:0,wrong:0,control:0};
const cases=[];
for(const file of readdirSync(base+'shards/core').sort()){
 const core=read(base+'shards/core/'+file);
 for(const [lemma,zh] of Object.entries(read(base+'shards/tr/zh/'+file))){
  if(!/^[가-힣]+$/u.test(lemma)||splitLemma(lemma)!==split)continue;
  const entries=contextSenses(core[lemma],zh,convert);
  for(const s of entries){
   if(!['명사','동사','형용사'].includes(s.pos))continue;
   const group=entries.filter(x=>x.pos===s.pos);
   if(group.length<2)continue;
   for(const query of new Set(s.labels)){
    if(!/^[㐀-鿿]{2,8}$/u.test(query)||group.some(x=>x!==s&&x.labels.includes(query)))continue;
    const senses=group.map(x=>({pos:x.pos,id:x.id,labels:x.labels.filter(l=>l!==query)}));
    if(!senses.every(x=>x.labels.length)||senses.some(x=>x.labels.some(l=>phraseEvidence(l,query))))continue;
    cases.push({senses,lemma,query,id:s.id});
   }
  }
 }
}
for(const [i,{senses,lemma,query,id}] of cases.entries()){
 report.total++;
 const match=synonymDecision(aliases,senses,lemma,query);
 if(match){
  report.recognized++;
  report[match.sense.id===id?'correct':'wrong']++;
 }
 const other=cases[(i+Math.floor(cases.length/2))%cases.length];
 if(synonymDecision(aliases,senses,lemma,other.query))report.control++;
}
console.log(report);
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/alias-recovery-'+split+'.json',JSON.stringify(report,null,2));
if(split==='test')assert.equal(report.total,4159);
assert.ok(report.correct/report.total>=.22&&report.correct/report.recognized>=.88&&report.control/report.total<.01);
