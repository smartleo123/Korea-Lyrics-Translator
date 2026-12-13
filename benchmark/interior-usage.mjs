// Mask each interior usage in every candidate before querying a shard.
// Only aggregate counts are persisted. Classification uses the visible gloss.
const e5=process.argv.includes('--e5')?await import('./e5-comparison.mjs'):null;
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {getDictionaryConverter,DICTIONARY_REVISION} from '../src/krdict.js';
import {runPanel} from './panel-runner.mjs';
import {contextSenses} from '../src/context-ranker.js';
import {splitLemma} from './rank-training.mjs';
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {releasedShard} from './release-dictionary.mjs';
import {displayAnnotation} from '../src/contextual-meaning.js';
import assert from 'node:assert/strict';
const convert=await getDictionaryConverter(),analyzer=await loadBenchmarkAnalyzer();
assert.equal(analyzer.name,'Kiwi');
const validation=process.argv.includes('--validation');
const sparse=process.argv.includes('--sparse');
const third=process.argv.includes('--third');
const predicates=process.argv.includes('--predicates');
assert.ok([validation,third,predicates,sparse].filter(Boolean).length<=1,'Select one usage panel');
const kinds=(validation||third||sparse)?{'명사':'NNG','동사':'VV','형용사':'VA'}:predicates?{'동사':'VV','형용사':'VA'}:{'명사':'NNG'};
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const dir='public/krdict/'+DICTIONARY_REVISION+'/shards/';
const norm=text=>text.normalize('NFKC').replace(/[^가-힣]/gu,'');
const known=new Set(['cases','holdout','unseen'].flatMap(n=>read('benchmark/sense-'+n+'.json').map(c=>c.lemma)));
for(const line of readFileSync('benchmark/lyric-contrasts.tsv','utf8').split('\n'))known.add(line.split('\t')[0]);
const hidden=new Set(),cases=[],digest=createHash('sha256');
for(const file of readdirSync(dir+'tr/zh').sort()){
 const core=read(dir+'core/'+file);
 for(const [lemma,groups] of Object.entries(read(dir+'tr/zh/'+file))){
  if(!/^[가-힣]+$/u.test(lemma)||known.has(lemma)||splitLemma(lemma)!==(validation?'validation':'test'))continue;
  const senses=contextSenses(core[lemma],groups,convert);
  if(senses.filter(s=>Object.hasOwn(kinds,s.pos)).length<2)continue;
  // New panel with no lemma in either of the regular dictionary panels.
  // Only the definition and at most one other usage survive per sense.
  if(sparse&&senses.some(s=>s.examples.length>=3))continue;
  const excluded=new Set(senses.flatMap(s=>s.examples.length?(sparse?[s.examples[0]]:third?s.examples.slice(0,2):[s.examples[0],...s.examples.slice(-1)]).map(norm):[]));
  for(const sense of senses){
   if(!Object.hasOwn(kinds,sense.pos)||sense.examples.length<(sparse?2:3))continue;
   const source=sense.examples[third?2:1],key=norm(source);
   if(excluded.has(key)||hidden.has(key)||!sense.labels.some(l=>senses.filter(s=>s.labels.includes(l)).length===1))continue;
   const tokens=analyzer.analyze(source),matches=tokens.filter(t=>t.text===(sense.pos==='명사'?lemma:lemma.slice(0,-1))&&t.pos===kinds[sense.pos]);
   if(matches.length!==1)continue;
   const start=matches[0].start;
   hidden.add(key);
   digest.update(JSON.stringify([lemma,source,sense.id,start]));
   cases.push({source,tokens,lemma,senses,id:sense.id,start,pos:kinds[sense.pos]});
  }
 }
}
async function fetcher(url){
 const response=await releasedShard(url);
 if(!response.ok||!url.includes('/core/'))return response;
 const shard=await response.json();
 for(const entries of Object.values(shard))for(const e of entries)for(const s of e.s){
  if(s.ex)s.ex=s.ex.filter(ex=>!hidden.has(norm(ex)));
 }
 return {ok:true,json:async()=>shard};
}
const hash=digest.digest('hex');
const hits=[];
const comparison={baseline:0,gains:0,losses:0,changed:0,related:0,relatedGains:0,relatedLosses:0};
function evaluate(parts,c){
 let offset=0;
 const part=parts.find(p=>(offset+=[...p.text].length)>c.start);
 const gloss=part?displayAnnotation(part):'';
 const owners=c.senses.filter(s=>s.labels.includes(gloss));
 const related=part?.semantic?.reason==='vector'&&part.semantic.neighbor!==part.semantic.cues[0].term;
 return {part,gloss,related,hit:Number(owners.length===1&&owners[0].id===c.id)};
}
for(let base=0;base<cases.length;base+=180){
 const baseline=[],batch=cases.slice(base,base+180),lines=await runPanel(batch,batch.map(()=>({text:''})),{fetcher,maxShards:Infinity,baseline});
 for(const [i,c] of batch.entries()){
  assert.equal(lines[i].map(p=>p.text).join(''),c.source);
  const old=evaluate(baseline[i],c),now=evaluate(lines[i],c);
  e5?.sample(c.pos,now.part,'',gloss=>{
   const owners=c.senses.filter(s=>s.labels.includes(gloss));
   return owners.length===1&&owners[0].id===c.id;
  });
  hits.push(now.hit);
  comparison.baseline+=old.hit;
  comparison.changed+=Number(old.gloss!==now.gloss);
  comparison.gains+=Number(now.hit>old.hit);
  comparison.losses+=Number(old.hit>now.hit);
  if(now.related){
   comparison.related++;
   comparison.relatedGains+=Number(now.hit>old.hit);
   comparison.relatedLosses+=Number(old.hit>now.hit);
  }
 }
}
const name=sparse?'sparse':validation?'validation':third?'third':predicates?'predicates':'nouns';
const count=indices=>({total:indices.length,hits:indices.reduce((total,i)=>total+hits[i],0)});
const indices=cases.map((_,i)=>i);
const report={name,hash,comparison,lemmas:new Set(cases.map(c=>c.lemma)).size,...count(indices),
 byPos:Object.fromEntries(Object.values(kinds).map(pos=>[pos,count(indices.filter(i=>cases[i].pos===pos))]))};
console.log(report);
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/interior-'+name+'.json',JSON.stringify(report,null,2));
if(validation){
 assert.equal(cases.length,2859);
}else if(sparse){
 assert.equal(hash,'d4cc5050de65d3b3198728148e10446c5891002ef3248b239e146ace1f0fa6c1');
}else if(third){
 assert.equal(hash,'c52d72073fb3702c750ea2d93fb39471bf0db0eb6764b76909fa32ab2e54f439');
 assert.ok(report.hits>=comparison.baseline);
 if(['ko','both'].includes(process.env.SEMANTIC_MODE||'both'))assert.ok(comparison.relatedGains>comparison.relatedLosses);
}else if(predicates){
 assert.equal(hash,'05225ad5dbf0f8f0915fcf5d722a790f98997ffe54559acf7ac14da3f5ef425f');
 assert.ok(report.hits>=504&&report.byPos.VA.hits>=75&&report.byPos.VV.hits>=429);
}else{
 assert.equal(hash,'313ceb91da668b0a140d3591ecebad300254f6a34b2562ab26e914a68150647a');
 assert.ok(report.hits>=842);
}

if(e5){
 const {groups}=await e5.compare('interior-'+name);
 const net=Object.values(groups).reduce((sum,g)=>sum+g.e5-g.previous,0);
 assert.ok(net>=0,'E5 regressed against the previous release on '+name);
}
