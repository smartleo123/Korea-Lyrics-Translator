// Offline diagnostic using the shipped Hanja map, actual analyzer offsets and
// the reference subtitle. A missing or repeated target is reported separately.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {releasedShard} from './release-dictionary.mjs';
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {annotateLine} from '../src/engine.js';
import {applyGrammarGlosses} from '../src/grammar-gloss.js';
import {completeUnannotatedKorean} from '../src/coverage.js';
import {applyGaruLemmaGlosses} from '../src/lemma-lookup.js';
import {COMMON_GLOSSARY} from '../src/glossary.js';
import {fillDictionaryGlosses} from '../src/krdict.js';
import {selectLineGlosses} from '../src/sense-selection.js';
import {displayAnnotation} from '../src/contextual-meaning.js';
import {recoverAttestedInflections} from '../src/inflection-recovery.js';
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const cases=['cases','holdout','unseen'].flatMap(name=>read('benchmark/sense-'+name+'.json'));
const analyzer=await loadBenchmarkAnalyzer();
const hanja=new Map(Object.entries(read('public/hanja-dict.json')));
const tokens=cases.map(c=>analyzer.analyze(c.source));
const contexts=cases.map(c=>({text:c.reference}));
const input=cases.map(({source},i)=>{
 const parts=completeUnannotatedKorean(applyGrammarGlosses(annotateLine(source,tokens[i],hanja),tokens[i],source));
 for(const part of parts){
  if(['native','unknown','ambiguous'].includes(part.type)&&!part.gloss&&Object.hasOwn(COMMON_GLOSSARY,part.text)){
   part.gloss=COMMON_GLOSSARY[part.text];
   part.translationSource='lexicon';
  }
 }
 return applyGaruLemmaGlosses(parts,tokens[i],COMMON_GLOSSARY);
});
await recoverAttestedInflections(input,contexts,{fetcher:releasedShard});
const metrics=await fillDictionaryGlosses(input,{fetcher:releasedShard,contexts,morphologies:tokens});
assert.equal(metrics.failed,0);
const lines=selectLineGlosses(input,contexts);
const rows=cases.map(({id,source,lemma,acceptedContains},i)=>{
 const line=lines[i];
 assert.equal(line.map(p=>p.text).join(''),source,id);
 const root=lemma.replace(/다$/u,'');
 const targets=tokens[i].filter(t=>t.text===root||t.text===lemma);
 if(targets.length!==1)return {id,located:false};
 let offset=0;
 for(const part of line){
  offset+=[...part.text].length;
  if(targets[0].start>=offset)continue;
  const gloss=displayAnnotation(part);
  return {id,located:true,gloss,provider:part.translationSource,pass:acceptedContains.some(a=>gloss.includes(a))};
 }
 return {id,located:false};
});
const summary={total:rows.length,located:rows.filter(r=>r.located).length,passed:rows.filter(r=>r.pass).length};
console.log(summary);
writeFileSync('benchmark/results/pipeline-coverage.json',JSON.stringify({summary,rows},null,2));
