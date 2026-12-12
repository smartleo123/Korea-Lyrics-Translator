// Predict the last example of every eligible sense. Remove every held-out
// example (including duplicates) from all candidate senses before ranking.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs';
import {DICTIONARY_REVISION,getDictionaryConverter} from '../src/krdict.js';
import {contextSenses,contextualGloss} from '../src/context-ranker.js';

const convert=await getDictionaryConverter();
const base='public/krdict/'+DICTIONARY_REVISION+'/shards/';
const read=name=>JSON.parse(readFileSync(name,'utf8'));
const exposed=new Set(['cases','holdout','unseen'].flatMap(name=>read('benchmark/sense-'+name+'.json')).map(c=>c.lemma));
const firstExample=process.argv.includes('--first');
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
  stats.lemmas++;
  for(const {text,id} of tests){
   const label=contextualGloss(train,lemma,text,'',first);
   const before=owner.get(first)===id,after=owner.get(label)===id;
   stats.total++;
   stats.baseline+=Number(before);
   stats.current+=Number(after);
   stats.improved+=Number(!before&&after);
   stats.regressed+=Number(before&&!after);
  }
 }
}
mkdirSync('benchmark/results',{recursive:true});
const report={position,revision:DICTIONARY_REVISION,metric:'KRDICT held-out example, supplied lemma, no Chinese context, unique label to sense ID',...stats};
writeFileSync(firstExample?'benchmark/results/examples-first.json':'benchmark/results/examples.json',JSON.stringify(report,null,2));
console.log(report);
assert.equal(stats.total,firstExample?23808:23797);
assert.ok(stats.improved-stats.regressed>=1000);
assert.ok(stats.improved>=5*stats.regressed);
