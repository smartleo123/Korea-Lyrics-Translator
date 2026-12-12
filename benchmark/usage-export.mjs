// Rotate the masked example across senses. All rotations of the same lemma
// stay in one split. Neither Chinese labels nor IDs become input features.
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs';
import {DICTIONARY_REVISION,getDictionaryConverter} from '../src/krdict.js';
import {splitLemma} from './rank-training.mjs';
import {exampleFeatures,exampleWeights,neuralScore} from '../src/example-features.js';
import {usageProfiles} from '../src/usage-profile.js';
import {contextSenses,previousContextualGloss} from '../src/context-ranker.js';
const convert=await getDictionaryConverter();
const base='public/krdict/'+DICTIONARY_REVISION+'/shards/';
const read=name=>JSON.parse(readFileSync(name,'utf8'));
const exposed=new Set(['cases','holdout','unseen'].flatMap(name=>read('benchmark/sense-'+name+'.json').map(c=>c.lemma)));
for(const line of readFileSync('benchmark/lyric-contrasts.tsv','utf8').split('\n'))exposed.add(line.split('\t')[0]);
const normalize=text=>text.normalize('NFKC').replace(/[^가-힣]/gu,'');
const rows=[];
for(const file of readdirSync(base+'tr/zh').sort()){
 const tr=read(base+'tr/zh/'+file);
 for(const [lemma,core] of Object.entries(read(base+'core/'+file))){
  const split=splitLemma(lemma);
  if(split==='test'||exposed.has(lemma)||!tr[lemma]||core.reduce((n,e)=>n+e.s.length,0)<2)continue;
  const senses=contextSenses(core,tr[lemma],convert);
  const owner=new Map();
  for(const sense of senses)for(const label of sense.labels)owner.set(label,owner.has(label)?null:sense.id);
  if(senses.length<2||!owner.get(senses[0].labels[0]))continue;
  for(const position of [-1,0,1]){
   const tests=senses.filter(s=>s.examples.length>=(position===1?3:2)).map(s=>({text:s.examples.at(position),id:s.id}));
   if(tests.length<2)continue;
   const hidden=new Set(tests.map(t=>normalize(t.text)));
   if(hidden.size!==tests.length)continue;
   const bank=senses.map(s=>({...s,examples:s.examples.filter(t=>!hidden.has(normalize(t)))}));
   for(const {text,id} of tests){
    const prior=previousContextualGloss(bank,lemma,text,'',bank[0].labels[0]);
    const extra=usageProfiles(bank,lemma,text),fs=exampleFeatures(bank,lemma,text).map(r=>r.features);
    const previous=bank.findIndex(s=>s.id===owner.get(prior));
    const old=fs.map(f=>0.4*f.reduce((n,x,i)=>n+x*exampleWeights[i],0)+0.6*neuralScore(f));
    rows.push({lemma,split,base:previous,old,y:bank.findIndex(s=>s.id===id),
      features:fs.map((f,i)=>f.concat(extra[i]))});
   }
  }
 }
}
mkdirSync('benchmark/results',{recursive:true});
console.log('Usage rows',rows.length);
writeFileSync('benchmark/results/usage-training.json',JSON.stringify(rows));
