// Paired literal and explicitly figurative KRDICT usages. No Chinese input.
// Hide every evaluated sentence in the dictionary before the first lookup.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {DICTIONARY_REVISION,getDictionaryConverter} from '../src/krdict.js';
import {contextSenses} from '../src/context-ranker.js';
import {displayAnnotation} from '../src/contextual-meaning.js';
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {releasedShard} from './release-dictionary.mjs';
import {runPanel} from './panel-runner.mjs';
import {splitLemma} from './rank-training.mjs';
const e5=process.argv.includes('--e5')?await import('./e5-comparison.mjs'):null;
const split=process.argv.includes('--dev')?'validation':'test';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const dir='public/krdict/'+DICTIONARY_REVISION+'/shards/';
const norm=t=>t.normalize('NFKC').replace(/[^가-힣]/gu,'');
const convert=await getDictionaryConverter(),analyzer=await loadBenchmarkAnalyzer();
assert.equal(analyzer.name,'Kiwi');
const known=new Set(['cases','holdout','unseen'].flatMap(n=>read('benchmark/sense-'+n+'.json').map(c=>c.lemma)));
for(const line of readFileSync('benchmark/lyric-contrasts.tsv','utf8').split('\n'))known.add(line.split('\t')[0]);
const hidden=new Set(),cases=[],digest=createHash('sha256');
const tagged=s=>s.definition?.includes('(비유적으로)');
for(const file of readdirSync(dir+'tr/zh').sort()){
 const core=read(dir+'core/'+file);
 for(const [lemma,translations] of Object.entries(read(dir+'tr/zh/'+file))){
  if(!/^[가-힣]+$/u.test(lemma)||known.has(lemma)||splitLemma(lemma)!==split)continue;
  const senses=contextSenses(core[lemma],translations,convert);
  if(!senses.some(tagged))continue;
  const pair=[];
  for(const figurative of [true,false]){
   for(const s of senses){
    if(Boolean(tagged(s))!==figurative||!['명사','동사','형용사'].includes(s.pos)||!s.examples.length)continue;
    if(pair.length&&s.pos!==pair[0].pos)continue;
    if(!s.labels.some(l=>!senses.some(other=>other!==s&&other.labels.includes(l))))continue;
    const source=s.examples.at(-1),key=norm(source);
    if(hidden.has(key)||pair.some(c=>c.key===key))continue;
    const tokens=analyzer.analyze(source);
    const targets=tokens.filter(t=>t.text===(s.pos==='명사'?lemma:lemma.slice(0,-1)));
    if(targets.length!==1)continue;
    pair.push({source,tokens,key,start:targets[0].start,lemma,id:s.id,pos:s.pos,senses,figurative});
    break;
   }
  }
  if(pair.length!==2)continue;
  for(const c of pair){
   cases.push(c);hidden.add(c.key);
   digest.update(JSON.stringify([lemma,c.key,c.id]));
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
const report={split,hash:digest.digest('hex'),pairs:cases.length/2};
for(const mode of ['isolated','withTopics']){
 const options={fetcher,maxShards:Infinity};
 if(mode==='isolated')options.topics=null;
 const lines=await runPanel(cases,cases.map(()=>({text:''})),options);
 const results=cases.map((c,i)=>{
  assert.equal(lines[i].map(p=>p.text).join(''),c.source);
  let offset=0;
  const p=lines[i].find(p=>(offset+=[...p.text].length)>c.start);
  if(e5&&mode==='withTopics')e5.sample(c.figurative?'figurative':'literal',p,'',label=>{
   const matches=c.senses.filter(s=>s.labels.includes(label));
   return matches.length===1&&matches[0].id===c.id;
  });
  const owners=c.senses.filter(s=>s.labels.includes(p?displayAnnotation(p):''));
  return {hit:owners.length===1&&owners[0].id===c.id,flag:Boolean(p?.semantic?.figurative)};
 });
 const hits=figurative=>results.filter((r,i)=>r.hit&&cases[i].figurative===figurative).length;
 report[mode]={figurative:hits(true),literal:hits(false),both:results.filter((r,i)=>i%2===0&&r.hit&&results[i+1].hit).length,
  detected:results.filter((r,i)=>r.flag&&cases[i].figurative).length,
  falseAlarms:results.filter((r,i)=>r.flag&&!cases[i].figurative).length};
}
console.log(report);
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/figurative-'+split+'.json',JSON.stringify(report,null,2));
assert.ok(report.pairs>=50);
if(split==='test'){
 assert.equal(report.hash,'167462c8e27bfbb503470162cb2fcee5a973389bd3cf9ec74b18c51714ddb5ff');
 assert.ok(report.withTopics.figurative>=25&&report.withTopics.literal>=37);
 assert.ok(report.withTopics.both>=18&&report.withTopics.falseAlarms<=9);
}

if(e5)await e5.compare('figurative-'+split);
