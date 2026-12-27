// Exact displayed Hanja, not a match against a Chinese gloss. No Chinese hints.
import assert from 'node:assert/strict';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {runPanel} from './panel-runner.mjs';
import {displayAnnotation} from '../src/contextual-meaning.js';
import {decodeOrigins,annotateOrigins,presentation} from '../src/hanja-origin.js';
import {DICTIONARY_REVISION,LOCAL_DICTIONARY} from '../src/krdict.js';
const db=decodeOrigins(JSON.parse(readFileSync('public/'+LOCAL_DICTIONARY+'origins-v3.json')),DICTIONARY_REVISION);
const old=new Map(Object.entries(JSON.parse(readFileSync('public/hanja-dict.json'))));
const hash=s=>createHash('sha256').update(s).digest('hex');
const split=(process.argv[2]||'--dev').replace(/^--/,'');
const reference=process.argv.find(arg=>arg.startsWith('--baseline='))?.slice(11);
const prior=reference?await import(pathToFileURL(resolve(reference,'src/hanja-origin.js'))):null;
const priorVersion=reference&&existsSync(resolve(reference,'public',LOCAL_DICTIONARY,'origins-v2.json'))?'origins-v2':'origins-v1';
const priorDb=reference?prior.decodeOrigins(JSON.parse(readFileSync(resolve(reference,'public',LOCAL_DICTIONARY,priorVersion+'.json'))),DICTIONARY_REVISION):null;
const panels={
 challenge:'f8ef2f967f3f90a897eb7cfd843687f72f64447fcfe3952d62616147ef70c1ab',
 'wiki-challenge':'afc9905f4b3123f9d595c02e3d818141225949f9ca01315caaf57c3afc10922a',
 'roots-dev':'0cf35330626e53786d31cf1117fafeb86209776e0a7fe105c5fe98525f369e61',
 roots:'803d568cf261b836f6ef9277106e2a1b6955abade1d78f23a504480735514878',
 'lines-contrast':'424ee9c01dde8589b8c5e5779ac79d288504e118f9fc88fe5e63fa56b5cbe06d',
 reserve:'a7db6ea17a853284c71561246847bd691f0877166b932e127b2151bce74e983d',
 'wiki-reserve':'a8962ec3cf885fddc9d5947f7e50fc4ec896313812f87ec26056bc5024610cf6',
 browser:'1455ae1a7ce5cb71a192842780059536fb9cf76318a9e72a15af436d538c9fee',
 transfer:'ed530e5cdaa767cb6133deae7c94f1c16a162d6d552c2a1d850626544b6e9abc',
 wiki:'29b24bcd22f66a45d08d86fcd44483e05e110222a607faa4198b61e600b91bcc',
 'lines-transfer':'e071cb793b2b6b144457c8c70264e0b9d527f660e0751c67b657192c24443232',
 dev:'e05abb0b4e4f4210414bd11a972684f0cf90d191ceca4afd657468906a0e4a42',
 test:'fe0f8916d499220bbb33f3b64823b3c94bb16de8bb43af14d5592b7095fb2cb2',
 fresh:'46b5687bc64bdc09acaa72bb4b794c3b5f6a2facaba766c497a2f81e75c55d10',
 final:'3a5ab9f084b8962fabf51e4802e8437fe0f5903b6fbb60ddf09e1e3e21981262',
 lines:'986d2e15a23f601c8cc2d3223e077729f6385320ac141b6ab090d6497ca4a6ed',
 'lines-final':'24d206c24e217b1642939b0c01716986f980301bd9c5def48099afa219b5ef14',
 'lines-fresh':'830df5ed7fa1b169946527deccbe36bd6d635ff297be3ff3255c3ccbab989786'
};
assert.ok(Object.hasOwn(panels,split));
const raw=readFileSync(split.startsWith('lines')?'benchmark/hanja-'+split+'.tsv':'benchmark/results/hanja-'+split+'.json');
assert.equal(hash(raw),panels[split]);
const cases=split.startsWith('lines')?raw.toString().trimEnd().split('\n').slice(1).map(line=>{
 const [word,expected,source]=line.split('\t');
 assert.equal(source.split(word).length,2);
 const gold=expected==='-'?'':expected;
 assert.ok(!gold||gold.length===word.length);
 return {word,gold,source,start:[...source.slice(0,source.indexOf(word))].length};
}):JSON.parse(raw);
assert.equal(new Set(cases.map(c=>c.source)).size,cases.length);
for(const c of cases){
 assert.equal([...c.source].slice(c.start,c.start+c.word.length).join(''),c.word);
 assert.ok(!c.gold||c.gold.length===c.word.length);
}
function original(part){
 const visible=part.type==='hanja'&&(!part.semantic||part.semantic.gloss===part.gloss);
 return visible?displayAnnotation(part).split(' · ')[0]:'';
}
function assess(c,parts,render){
 let offset=0,claim='',exact=true,wrong=false;
 for(const p of parts){
  const start=offset;offset+=[...p.text].length;
  if(start>=c.start+c.word.length||offset<=c.start)continue;
  const spelling=render(p);
  if(!spelling)continue;
  claim+=spelling;
  const local=start-c.start;
  if(local<0||c.gold.slice(local,local+spelling.length)!==spelling.normalize('NFC'))wrong=true;
  if(start<c.start||start+spelling.length>c.start+c.word.length||
     start!==c.start+claim.length-spelling.length)exact=false;
 }
 const correct=!!claim&&exact&&claim.normalize('NFC')===c.gold;
 return {claim,correct,wrong};
}
function printed(view){
 return p=>{
   const {kind,suffix,annotation}=view(p);
   if(kind!=='hanja')return '';
   const shown=suffix?suffix.slice(1,-1):annotation;
   assert.equal(shown,p.origin.spelling);
   return shown;
 };
}
function report(rows){
 const gold=rows.filter(r=>r.gold).length,claims=rows.filter(r=>r.claim).length;
 const hits=rows.filter(r=>r.correct).length;
 const falsePositive=rows.filter(r=>!r.gold&&r.claim).length;
 const wrongSpelling=rows.filter(r=>r.gold&&r.wrong).length;
 return {count:rows.length,gold,claims,hits,falsePositive,wrongSpelling,
  partial:claims-hits-falsePositive-wrongSpelling,
  missing:gold-claims+falsePositive,precision:hits/claims,recall:hits/gold,f1:2*hits/(claims+gold)};
}
const analyzer=await loadBenchmarkAnalyzer();
assert.equal(analyzer.name,'Kiwi');
const before=[],after=[];
for(let i=0;i<cases.length;i+=96){
 const batch=cases.slice(i,i+96).map(c=>({...c,tokens:analyzer.analyze(c.source)}));
 const lines=await runPanel(batch,batch.map(()=>({text:''})),{maxShards:Infinity});
 for(const [j,parts] of lines.entries()){
  const c=batch[j];
  assert.equal(parts.map(p=>p.text).join(''),c.source);
  if(prior)prior.annotateOrigins(parts,c.tokens,priorDb,old);
  const previous=assess(c,parts,prior?printed(prior.presentation):original);
  before.push({...previous,gold:c.gold});
  annotateOrigins(parts,c.tokens,db,old);
  const result=assess(c,parts,printed(presentation));
  if(process.argv.includes('--errors')&&!result.correct&&(result.claim||c.gold))
   console.log(c.word,c.gold,previous.claim,'=>',result.claim,c.source);
  after.push({...result,gold:c.gold});
 }
}
function comparison(filter){
 const select=rows=>rows.filter((_,i)=>filter(cases[i]));
 const a=select(before),b=select(after);
 return {before:report(a),after:report(b),
  gained:b.filter((r,i)=>r.correct&&!a[i].correct).length,
  lost:b.filter((r,i)=>!r.correct&&a[i].correct).length};
}
const summary={split,baseline:prior?priorVersion:"pre-origin",sha256:hash(raw),headwords:new Set(cases.map(c=>c.word)).size,
 all:comparison(()=>true),
 existing:comparison(c=>old.has(c.word)),
 outsideOriginalLexicon:comparison(c=>!old.has(c.word)),
 shortLines:comparison(c=>c.source.trim().split(/\s+/).length<=6),
 two:comparison(c=>c.word.length===2),
 long:comparison(c=>c.word.length>=3)};
writeFileSync('benchmark/results/hanja-'+split+'-metrics.json',JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify(summary,null,2));
