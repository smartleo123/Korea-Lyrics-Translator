import data from '../src/idioms.json' with {type:'json'};
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {runPanel,semantics} from './panel-runner.mjs';
import {displayAnnotation} from '../src/contextual-meaning.js';
import {rerankDictionaryLines} from '../src/dictionary-evidence.js';
import {selectLineGlosses} from '../src/sense-selection.js';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
// A headword recognition test, not a score for translations of natural lyrics.
const graph=JSON.parse(readFileSync('public/krdict/'+data.revision+'/topics-v1.json','utf8'));
assert.equal(graph.revision,data.revision);
const topics=graph.lexicon;
const a=await loadBenchmarkAnalyzer();
assert.equal(a.name,'Kiwi');
const line=source=>({source,tokens:a.analyze(source)});
const probes=Object.entries(data.phrases).filter(([p])=>p.split(' ').length>=3);
let stats={n:probes.length,marked:0,detected:0,subtitle:0,acrossPunctuation:0,acrossBlank:0,unstable:0};
for(let i=0;i<probes.length;i+=25){
 const batch=probes.slice(i,i+25);
 const group=batch.flatMap(([phrase])=>{
  const words=phrase.split(' '),pred=words.pop(),pre=words.join(' ');
  return [pre,pred,'',pre+'!',pred,'',pre,'',pred,''].map(line);
 });
 const blank=group.map(()=>({text:''})),zh=group.map((_,i)=>({text:i%10===1?batch[Math.floor(i/10)][1]:''}));
 const lines=await runPanel(group,blank,{joinLines:true,topics,semantics});
 const edited=selectLineGlosses(rerankDictionaryLines(lines,zh),zh,{joinLines:true,topics,semantics});
 const restored=selectLineGlosses(rerankDictionaryLines(edited,blank),blank,{joinLines:true,topics,semantics});
 for(const [j,parts] of lines.entries()){
  assert.equal(parts.map(p=>p.text).join(''),group[j].source);
  const key=j%10,idx=Math.floor(j/10);
  if(![1,4,8].includes(key))continue;
  const t=parts[0],idiom=t.idiom;
  if(key===1){
   if(t.dictionaryEvidence?.frame?.continued)stats.marked++;
   if(idiom?.phrase===batch[idx][0])stats.detected++;
   if(edited[j][0].idiom?.phrase===batch[idx][0]&&displayAnnotation(edited[j][0])===batch[idx][1])stats.subtitle++;
   if(displayAnnotation(t)!==displayAnnotation(restored[j][0]))stats.unstable++;
  }else if(idiom||t.dictionaryEvidence?.frame?.continued)stats[key===4?'acrossPunctuation':'acrossBlank']++;
 }
}
console.log(stats);

mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/split-idioms.json',JSON.stringify(stats,null,2));
assert.equal(stats.n,276);
assert.ok(stats.detected>=275&&stats.subtitle>=275);
assert.equal(stats.acrossPunctuation+stats.acrossBlank+stats.unstable,0);
