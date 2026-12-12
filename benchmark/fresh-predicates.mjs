// New probe: interior examples only. No Chinese, no training/validation
// lemmas and no exposed target lemmas from the regression panels.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {DICTIONARY_REVISION,getDictionaryConverter} from '../src/krdict.js';
import {splitLemma} from './rank-training.mjs';
import {contextSenses,contextualGloss} from '../src/context-ranker.js';

const base='public/krdict/'+DICTIONARY_REVISION+'/shards/';
const convert=await getDictionaryConverter();
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const excluded=new Set(['cases','holdout','unseen'].flatMap(n=>read('benchmark/sense-'+n+'.json').map(r=>r.lemma)));
for(const line of readFileSync('benchmark/lyric-contrasts.tsv','utf8').split('\n'))excluded.add(line.split('\t')[0]);
const norm=text=>text.normalize('NFKC').replace(/[^가-힣]/gu,'');
const fingerprint=createHash('sha256');
const rows=[];
for(const file of readdirSync(base+'tr/zh').sort()){
 const core=read(base+'core/'+file),translations=read(base+'tr/zh/'+file);
 for(const [lemma,tr] of Object.entries(translations)){
  if(!lemma.endsWith('다')||excluded.has(lemma)||splitLemma(lemma)!=='test')continue;
  const senses=contextSenses(core[lemma],tr,convert);
  const seen=new Set(senses.flatMap(s=>s.examples.length?[norm(s.examples[0]),norm(s.examples.at(-1))]:[]));
  const probes=senses.filter(s=>['동사','형용사'].includes(s.pos)&&s.examples.length>=3)
   .map(s=>({text:s.examples[1],expected:s.id,pos:s.pos})).filter(p=>!seen.has(norm(p.text)));
  const hidden=new Set(probes.map(p=>norm(p.text)));
  if(probes.length<2||hidden.size!==probes.length)continue;
  const bank=senses.map(s=>({...s,examples:s.examples.filter(e=>!hidden.has(norm(e)))}));
  const owner=new Map();
  for(const s of bank)for(const label of new Set(s.labels))owner.set(label,owner.has(label)?null:s.id);
  const first=bank[0].labels[0];
  if(!owner.get(first))continue;
  for(const {text,expected,pos} of probes){
   fingerprint.update(JSON.stringify([lemma,text,expected]));
   const output=contextualGloss(bank,lemma,text,'',first);
   rows.push({lemma,pos,hit:owner.get(output)===expected,first:owner.get(first)===expected});
  }
 }
}
const stats=items=>({lemmas:new Set(items.map(r=>r.lemma)).size,total:items.length,first:items.filter(r=>r.first).length,hits:items.filter(r=>r.hit).length});
const report={revision:DICTIONARY_REVISION,sha256:fingerprint.digest('hex'),all:stats(rows),
 verbs:stats(rows.filter(r=>r.pos==='동사')),adjectives:stats(rows.filter(r=>r.pos==='형용사'))};
console.log(report);
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/predicates.json',JSON.stringify(report,null,2));
assert.equal(report.sha256,'e54eb893cf2fa230e1521fbcf5d672f7d4aed89778eaa79b45af27e47ca1c50f');
assert.ok(report.all.hits>=875&&report.verbs.hits>=661&&report.adjectives.hits>=214);
