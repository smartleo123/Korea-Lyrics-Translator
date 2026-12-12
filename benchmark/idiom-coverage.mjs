// Measure pattern detection, not figurative meaning accuracy. The lexicon
// contains headwords, never the accompanying KRDICT example sentences.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs';
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {runPanel} from './panel-runner.mjs';
import data from '../src/idioms.json' with {type:'json'};
import {DICTIONARY_REVISION} from '../src/krdict.js';
assert.equal(data.revision,DICTIONARY_REVISION);
const analyzer=await loadBenchmarkAnalyzer();
assert.equal(analyzer.name,'Kiwi');
const dir='public/krdict/'+data.revision+'/shards/core/';
const seen=new Set(),cases=[];
for(const file of readdirSync(dir).sort()){
 for(const [key,entries] of Object.entries(JSON.parse(readFileSync(dir+file,'utf8')))){
  const phrase=key.replace(/\(([을를이가])\)/gu,'$1');
  if(!Object.hasOwn(data.phrases,phrase))continue;
  const source=entries[0].s[0].ex?.at(-1);
  if(!source||seen.has(source))continue;
  seen.add(source);
  cases.push({phrase,source,tokens:analyzer.analyze(source)});
 }
}
const report={phrases:Object.keys(data.phrases).length,examples:cases.length,detected:0,shown:0,other:0};
for(let i=0;i<cases.length;i+=80){
 const batch=cases.slice(i,i+80);
 const lines=await runPanel(batch,batch.map(()=>({text:''})));
 for(const [j,line] of lines.entries()){
  const {phrase,source}=batch[j];
  assert.equal(line.map(p=>p.text).join(''),source);
  const found=line.find(p=>p.idiom?.phrase===phrase);
  if(found)report.detected++;
  if(found?.idiom.show)report.shown++;
  if(line.some(p=>p.idiom&&p.idiom.phrase!==phrase))report.other++;
 }
}
console.log(report);
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/idioms.json',JSON.stringify(report,null,2));
assert.ok(report.examples===1500&&report.detected>=1122&&report.shown>=199&&report.other<=31);
