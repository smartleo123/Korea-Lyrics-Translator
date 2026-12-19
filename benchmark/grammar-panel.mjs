// Authored development regressions, not an independent accuracy estimate.
// Evaluate visible labels without a Chinese reference or a translation service.
import assert from 'node:assert/strict';
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {runPanel} from './panel-runner.mjs';
import {displayAnnotation} from '../src/contextual-meaning.js';
const items=[
 ['날 사랑하지 마',{날:'我',사랑:'愛',마:'不要'}],
 ['널 보고 싶어',{널:'你',싶어:'想要'}],
 ['나도 가고 싶었어',{싶었어:'想要'}],
 ['잊고싶어',{싶어:'想要'}],
 ['기억하지 못했어',{기억:'記',못했어:'不能'}],
 ['너를 잊지 못해',{못해:'不能'}],
 ['떠나지 마세요',{마세요:'不要'}],
 ['웃지 말고 울지 마',{말고:'不要',마:'不要'}],
 ['보고 싶지 않아',{싶지:'想要',않아:'不'}],
 ['미안해',{미안:'抱歉'}],
 ['약속해',{약속:'約定'}],
 ['사랑했어',{사랑:'愛'}],
 ['행복해',{행복:'幸福'}],
 ['네 번',{네:'四',번:'次'}],
 ['네 시',{네:'四',시:'點'}],
 ['네 눈',{네:'你的'}],
 ['해가 뜨는 날',{해가:'太陽',날:'日子'}],
 ['🎵 날 보며 웃어',{날:'我'}],
 ['네가 날 사랑한다면',{네가:'你',날:'我',사랑:'愛'}]
];
const analyzer=await loadBenchmarkAnalyzer();
const cases=items.map(([source])=>({source,tokens:analyzer.analyze(source)}));
const lines=await runPanel(cases,items.map(()=>({text:''})));
let total=0,passed=0,missing=0;
for(const [i,parts] of lines.entries()){
 const [source,targets]=items[i];
 assert.equal(parts.map(p=>p.text).join(''),source);
 for(const [word,label] of Object.entries(targets)){
  total++;
  const part=parts.find(p=>p.text===word);
  const actual=part?displayAnnotation(part):'';
  if(!actual)missing++;
  if(actual.includes(label))passed++;
  else console.log({source,word,label,actual});
 }
}
console.log({analyzer:analyzer.name,lines:items.length,total,passed,missing});
assert.equal(passed,total);
