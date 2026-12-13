// Original synthetic Korean minimal contrasts, never used in training.
// Grade the displayed word at a predeclared offset, not anywhere in the line.
const e5=process.argv.includes('--e5')?await import('./e5-comparison.mjs'):null;
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {runPanel} from './panel-runner.mjs';
import {displayAnnotation} from '../src/contextual-meaning.js';

const raw=readFileSync('benchmark/lyric-contrasts.tsv','utf8');
assert.equal(createHash('sha256').update(raw).digest('hex'),'31f77a59a36f57fa8a72d9617f32fd1adb2cf878e0b4d93dea522fd51da498e8','Review panel version before changing examples');
const analyzer=await loadBenchmarkAnalyzer();
assert.equal(analyzer.name,'Kiwi');
const cases=raw.trimEnd().split(/\r?\n/).slice(1).map(line=>{
 const [lemma,marked,zh,expected]=line.split('\t');
 const [,before,target,after]=marked.match(/^([^\[\]]*)\[([^\[\]]+)\]([^\[\]]*)$/u);
 const source=before+target+after;
 return {source,lemma,zh,start:[...before].length,end:[...before+target].length,
  accepted:expected.split('|'),tokens:analyzer.analyze(source)};
});
const exposed=new Set(['cases','holdout','unseen'].flatMap(name=>JSON.parse(readFileSync('benchmark/sense-'+name+'.json')).map(r=>r.lemma)));
assert.equal(new Set(cases.map(c=>c.source)).size,cases.length);
assert.equal(new Set(cases.map(c=>c.lemma)).size,cases.length/2);
for(const [i,c] of cases.entries()){
 assert.ok(!exposed.has(c.lemma));
 assert.equal(c.lemma,cases[i^1].lemma);
 assert.ok(!c.accepted.some(a=>!a||cases[i^1].accepted.includes(a)));
}
const report={sha256:createHash('sha256').update(raw).digest('hex'),cases:cases.length,summary:{},rows:cases.map((c,i)=>({index:i,lemma:c.lemma}))};
for(const mode of ['ko','zh','swapped']){
 const translations=cases.map((c,i)=>({text:mode==='ko'?'':mode==='zh'?c.zh:cases[i^1].zh}));
 const lines=await runPanel(cases,translations);
 for(const [i,c] of cases.entries()){
  assert.equal(lines[i].map(p=>p.text).join(''),c.source);
  let offset=0;
  const part=lines[i].find(p=>{
   const start=offset;offset+=[...p.text].length;
   return start<=c.start&&offset>=c.end;
  });
  e5?.sample(mode,part,translations[i].text,g=>c.accepted.includes(g));
  const gloss=part?displayAnnotation(part):'';
  report.rows[i][mode]={gloss,hit:c.accepted.includes(gloss)};
 }
 report.summary[mode]={hits:report.rows.filter(r=>r[mode].hit).length,
  both:report.rows.filter((r,i)=>i%2===0&&r[mode].hit&&report.rows[i+1][mode].hit).length,
  missing:report.rows.filter(r=>!r[mode].gloss).length};
}
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/contrasts.json',JSON.stringify(report,null,2));
console.log(report.sha256,report.summary);

// Fixed regression checks, not population-level accuracy targets.
assert.equal(cases.length,60);
assert.ok(report.summary.zh.hits>=54);
assert.ok(report.summary.zh.both>=22);
assert.ok(report.summary.ko.hits>=35);
assert.ok(report.summary.zh.missing<=2);
assert.ok(report.summary.ko.both>=7);
assert.ok(report.summary.swapped.hits>=10);

if(e5){
 const {groups}=await e5.compare('contrasts');
 for(const key of ['ko','zh']){
  assert.equal(groups[key].baseline,report.summary[key].hits);
  assert.ok(groups[key].e5>=groups[key].baseline);
  assert.ok(groups[key].e5>=groups[key].previous);
 }
}
