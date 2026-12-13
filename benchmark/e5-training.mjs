// Only train lemmas supply queries or candidates. Never pair a usage with
// a passage containing itself, even when it belongs to a competing sense.
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {splitLemma} from './rank-training.mjs';
import {DICTIONARY_REVISION,getDictionaryConverter} from '../src/krdict.js';
import {contextSenses} from '../src/context-ranker.js';
import {e5Task,e5Features} from '../src/e5-sense.js';
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const normalize=text=>text.normalize('NFKC').replace(/[^가-힣]/gu,'');
const dir='public/krdict/'+DICTIONARY_REVISION+'/shards/';
const excluded=new Set(),blocked=new Set();
for(const file of ['cases','holdout','unseen']){
 for(const row of read('benchmark/sense-'+file+'.json')){
  excluded.add(row.lemma);
  blocked.add(normalize(row.source));
 }
}
for(const line of readFileSync('benchmark/lyric-contrasts.tsv','utf8').trimEnd().split('\n').slice(1)){
 const [lemma,source]=line.split('\t');
 excluded.add(lemma);
 blocked.add(normalize(source));
}
const convert=await getDictionaryConverter();
const groups=[];
for(const file of readdirSync(dir+'tr/zh').sort()){
 const core=read(dir+'core/'+file);
 for(const [lemma,zh] of Object.entries(read(dir+'tr/zh/'+file))){
  if(!/^[가-힣]+$/u.test(lemma))continue;
  if(splitLemma(lemma)!=='train'||excluded.has(lemma)){
   for(const entry of core[lemma]||[])for(const sense of entry.s)for(const text of sense.ex||[])blocked.add(normalize(text));
   continue;
  }
  const senses=contextSenses(core[lemma],zh,convert);
  for(const pos of ['명사','동사','형용사']){
   const choices=senses.filter(s=>s.pos===pos);
   if(choices.length<2||choices.length>16||choices.some(s=>!s.definition))continue;
   groups.push({lemma,choices});
  }
 }
}
const rows=[],used=new Set(),texts=[],indices=new Map();
function index(text){
 if(!indices.has(text)){indices.set(text,texts.length);texts.push(text);}
 return indices.get(text);
}
for(const {lemma,choices} of groups){
 const first=choices.map(s=>({...s,examples:s.examples.slice(0,1)}));
 if(first.some(s=>s.examples.some(t=>blocked.has(normalize(t)))))continue;
 const reserved=new Set(first.flatMap(s=>[s.definition,...s.examples]).map(normalize));
 const samples=choices.flatMap((s,target)=>s.examples.slice(1).map(source=>({source,target,key:normalize(source)})));
 for(const {source,target,key} of samples){
  if(!key||used.has(key)||blocked.has(key)||reserved.has(key)||samples.some(s=>s.key===key&&s.target!==target))continue;
  if(!source.includes(' ')||source.length>150)continue;
  used.add(key);
  const {query,passages}=e5Task(lemma,source,first);
  const lexical=e5Features(first,lemma,source);
  rows.push({lemma,query:index(query),passages:passages.map(index),target,lexical});
 }
}
const output=JSON.stringify({revision:DICTIONARY_REVISION,texts,rows});
const sha256=createHash('sha256').update(output).digest('hex');
console.log({examples:rows.length,lemmas:new Set(rows.map(r=>r.lemma)).size,texts:texts.length,sha256});
assert.equal(sha256,'1e602b9887450c85f1a67867c6cc078419fec12a355b7f207c183854b3aead52',
 'Review the training split, dictionary and feature changes before refitting');
if(!process.argv.includes('--check')){
 mkdirSync('benchmark/results',{recursive:true});
 writeFileSync('benchmark/results/e5-training.json',output);
}
