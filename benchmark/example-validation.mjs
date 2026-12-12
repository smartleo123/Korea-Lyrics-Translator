// Predict the last example of every eligible sense. Remove every held-out
// example (including duplicates) from all candidate senses before ranking.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs';
import {DICTIONARY_REVISION,getDictionaryConverter} from '../src/krdict.js';
import {splitLemma} from './rank-training.mjs';
import {train as fit} from './local-rank-training.mjs';
import {exampleFeatures,exampleWeights} from '../src/example-features.js';
import {contextSenses,contextualGloss,previousContextualGloss} from '../src/context-ranker.js';

const convert=await getDictionaryConverter();
const base='public/krdict/'+DICTIONARY_REVISION+'/shards/';
const read=name=>JSON.parse(readFileSync(name,'utf8'));
const exposed=new Set(['cases','holdout','unseen'].flatMap(name=>read('benchmark/sense-'+name+'.json')).map(c=>c.lemma));
const firstExample=process.argv.includes('--first');
const refit=process.argv.includes('--refit');
if(refit&&firstExample)throw Error('Training uses the last example only');
const training=[];
const exportRows=process.argv.includes('--export-train');
if(exportRows&&(firstExample||refit))throw Error('Export uses last examples only and cannot refit');
const rows=[];
const heldOut={lemmas:0,total:0,previous:0,current:0,gains:0,losses:0};
const position=firstExample?0:-1;
const stats={total:0,lemmas:0,baseline:0,current:0,improved:0,regressed:0};
const normalize=text=>text.normalize('NFKC').replace(/[^가-힣]/gu,'');
const files=new Set(readdirSync(base+'tr/zh'));
for(const file of readdirSync(base+'core').sort()){
 if(!files.has(file))continue;
 const tr=read(base+'tr/zh/'+file);
 for(const [lemma,core] of Object.entries(read(base+'core/'+file))){
  if(exposed.has(lemma)||!tr[lemma]||core.reduce((n,e)=>n+e.s.length,0)<2)continue;
  const senses=contextSenses(core,tr[lemma],convert);
  const tests=senses.filter(s=>s.examples.length>=2).map(s=>({text:s.examples.at(position),id:s.id}));
  if(tests.length<2)continue;
  const hidden=new Set(tests.map(t=>normalize(t.text)));
  if(hidden.size!==tests.length)continue;
  const train=senses.map(s=>({...s,examples:s.examples.filter(t=>!hidden.has(normalize(t)))}));
  const owner=new Map();
  for(const sense of train)for(const label of sense.labels)owner.set(label,owner.has(label)?null:sense.id);
  const first=train[0].labels[0];
  if(!owner.get(first))continue;
  const split=splitLemma(lemma);
  if(exportRows&&split==='test')continue;
  if(split==='test')heldOut.lemmas++;
  stats.lemmas++;
  for(const {text,id} of tests){
   if(exportRows){
    const prior=previousContextualGloss(train,lemma,text,'',first);
    rows.push({split,lemma,y:train.findIndex(s=>s.id===id),base:train.findIndex(s=>s.id===owner.get(prior)),
     features:exampleFeatures(train,lemma,text).map(r=>r.features)});
    continue;
   }
   const label=contextualGloss(train,lemma,text,'',first);
   const before=owner.get(first)===id,after=owner.get(label)===id;
   if(refit&&split==='train'){
    training.push({lemma,expectedId:id,features:exampleFeatures(train,lemma,text)});
   }
   if(split==='test'){
    const previous=owner.get(previousContextualGloss(train,lemma,text,'',first))===id;
    heldOut.total++;
    heldOut.previous+=Number(previous);
    heldOut.current+=Number(after);
    heldOut.gains+=Number(!previous&&after);
    heldOut.losses+=Number(previous&&!after);
   }
   stats.total++;
   stats.baseline+=Number(before);
   stats.current+=Number(after);
   stats.improved+=Number(!before&&after);
   stats.regressed+=Number(before&&!after);
  }
 }
}
if(exportRows){
 mkdirSync('benchmark/results',{recursive:true});
 writeFileSync('benchmark/results/context-training.json',JSON.stringify({rows,weights:exampleWeights}));
 console.log('Training and validation',rows.length);
 process.exit(0);
}
if(refit){
 const weights=fit(training,{epochs:55,l2:0.002,rate:0.6});
 console.log('Training cases',training.length);
 assert.deepEqual(weights.map(w=>Number(w.toFixed(5))),exampleWeights);
}
mkdirSync('benchmark/results',{recursive:true});
const report={position,heldOut,revision:DICTIONARY_REVISION,metric:'KRDICT held-out example, supplied lemma, no Chinese context, unique label to sense ID',...stats};
writeFileSync(firstExample?'benchmark/results/examples-first.json':'benchmark/results/examples.json',JSON.stringify(report,null,2));
console.log(report);
assert.equal(stats.total,firstExample?23808:23797);
assert.ok(stats.improved-stats.regressed>=1000);
assert.ok(stats.improved>=5*stats.regressed);
assert.equal(heldOut.total,firstExample?4513:4511);
assert.ok(heldOut.current>=(firstExample?2400:2310));
assert.ok(heldOut.gains>=4*heldOut.losses);
