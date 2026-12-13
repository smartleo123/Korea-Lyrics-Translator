// Frozen, reference-separated multisource sense diagnostic. No production imports
// from this file. Only anonymous per-occurrence outcomes and aggregates are saved.
const e5=process.argv.includes('--e5')?await import('./e5-comparison.mjs'):null;
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {DICTIONARY_REVISION,getDictionaryConverter} from '../src/krdict.js';
import {contextSenses} from '../src/context-ranker.js';
import {splitLemma} from './rank-training.mjs';
import {vote,languages,summarize,classify} from './independent-metrics.mjs';
import {displayAnnotation} from '../src/contextual-meaning.js';
import {runPanel} from './panel-runner.mjs';
const digest=s=>createHash('sha256').update(s).digest('hex');
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[^가-힣a-z0-9]/gu,'');
const gitId=path=>execFileSync('git',['-C',path,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dictionary=process.env.LANG_DICT||'../kdict',corpus=process.env.NTREX||'../ntrex';
const short=process.argv.includes('--short'),name=short?'short':'ntrex';
assert.equal(gitId(dictionary),DICTIONARY_REVISION);
const version='468c6b69c7f6a75d31d4743d9daba2af566cc18d';
function news(){
 assert.equal(gitId(corpus),version);
 const columns={ko:'ref.kor',zh:'ref.zho-TW',en:'src.eng',ja:'ref.jpn',es:'ref.spa',fr:'ref.fra',ru:'ref.rus'};
 const rows=Array.from({length:1997},(_,i)=>({id:String(i+1)}));
 for(const [key,file] of Object.entries(columns)){
  const lines=readFileSync(corpus+'/NTREX-128/newstest2019-'+file+'.txt','utf8').trimEnd().split(/\r?\n/u);
  assert.equal(lines.length,rows.length);
  lines.forEach((line,i)=>{rows[i][key]=line;});
 }
 return rows;
}
const source=short?read('benchmark/results/short-panel.json'):news();
const analyzer=await loadBenchmarkAnalyzer();
assert.equal(analyzer.name,'Kiwi','Use the deployed Kiwi model');
const convert=await getDictionaryConverter();
const exposed=['cases','holdout','unseen'].flatMap(n=>read('benchmark/sense-'+n+'.json'));
const known=new Set(exposed.map(r=>r.lemma)),seen=new Set(exposed.map(r=>normalize(r.source)));
const shards=new Map(),inventory=new Map();
function lookup(dir,lemma){
 const path=dir+'/'+lemma.codePointAt(0).toString(16)+'.json';
 if(!shards.has(path))shards.set(path,existsSync(path)?read(path):{});
 return shards.get(path)[lemma];
}
const packaged='public/krdict/'+DICTIONARY_REVISION+'/shards/';
function entries(lemma){
 if(inventory.has(lemma))return inventory.get(lemma);
 const core=lookup(packaged+'core',lemma),zh=lookup(packaged+'tr/zh',lemma);
 const senses=contextSenses(core,zh,convert);
 if(senses.length>1){
  for(const lang of languages){
   const groups=lookup(dictionary+'/shards/tr/'+lang,lemma);
   if(!groups||groups.length!==core.length)continue;
   core.forEach((entry,i)=>{
    if(groups[i]?.length!==entry.s.length)return;
    groups[i].forEach((row,j)=>{
     const target=senses.find(s=>s.id===entry.i+'-'+(j+1));
     if(target&&typeof row?.[0]==='string')target[lang]=row[0];
    });
   });
  }
 }
 inventory.set(lemma,senses);
 return senses;
}
const selected=[],stats={source:source.length,unique:0,eligible:0};
for(const r of source){
 const key=normalize(r.ko);
 if(!key||seen.has(key))continue;
 seen.add(key);stats.unique++;
 const tokens=analyzer.analyze(r.ko);
 const line={source:r.ko,zh:r.zh,tokens,targets:[]};
 for(const token of tokens){
  if(!/^(NNG|VV|VA|MAG)$/u.test(token.pos)||!/^[가-힣]+$/u.test(token.text))continue;
  if(tokens.filter(t=>t.text===token.text).length!==1)continue;
  const lemma=/^(VV|VA)$/u.test(token.pos)?token.text+'다':token.text;
  if(known.has(lemma))continue;
  const senses=entries(lemma);
  if(senses.length<2||senses.some(s=>s.examples.some(e=>normalize(e)===key)))continue;
  stats.eligible++;
  const id=vote(senses,Object.fromEntries(languages.map(lang=>[lang,r[lang]])));
  if(!id)continue;
  const sentence=digest(name+':'+r.id).slice(0,16);
  line.targets.push({lemma,pos:token.pos,start:token.start,id,senses,sentence});
 }
 if(line.targets.length)selected.push(line);
}
assert.ok(selected.length>1,'Too few sentences to run negative control');
if(!short)assert.ok(selected.length>=500,'Check source alignment and missing translation shards');
console.log(name,stats,selected.length);
const modes=short?['ko']:['ko','zh','mismatched'];
const targets=selected.flatMap(s=>s.targets);
for(const mode of modes){
 const contexts=selected.map((line,i)=>({text:mode==='ko'?'':mode==='zh'?line.zh:selected[(i+1)%selected.length].zh}));
 const lines=await runPanel(selected.map(({source,tokens})=>({source,tokens})),contexts);
 for(const [i,line] of lines.entries()){
  assert.equal(line.map(p=>p.text).join(''),selected[i].source);
  for(const t of selected[i].targets){
   let offset=0;
   const word=line.find(p=>(offset+=[...p.text].length)>t.start);
   e5?.sample(mode,word,contexts[i].text,g=>classify(t.senses,t.id,g)==='hit',splitLemma(t.lemma)==='test');
   t[mode]=classify(t.senses,t.id,word?displayAnnotation(word):'');
  }
 }
}
const rows=targets.map(({lemma,start,sentence,id,senses,...scores})=>({
 sentence,start,lemma:digest(lemma).slice(0,16),id:digest(id).slice(0,16),test:splitLemma(lemma)==='test',
 first:id===senses[0].id?'hit':'other',...scores
}));
const metrics=['first',...modes];
const report={name,revision:gitId('.'),dictionary:DICTIONARY_REVISION,
 source:short?digest(JSON.stringify(source)):version,stats,all:summarize(rows,metrics),
 byPos:Object.fromEntries(['NNG','VV','VA','MAG'].map(pos=>[pos,summarize(rows.filter(r=>r.pos===pos),metrics)])),
 heldOut:summarize(rows.filter(r=>r.test),metrics),nonFirst:summarize(rows.filter(r=>r.first==='other'),metrics)};
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/'+name+'-diagnostic.json',JSON.stringify({...report,rows},null,2));
console.log(JSON.stringify(report));

if(e5)await e5.compare(name);
