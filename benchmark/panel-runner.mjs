import assert from 'node:assert/strict';
import {releasedShard} from './release-dictionary.mjs';
import {annotateLine} from '../src/engine.js';
import {applyGrammarGlosses} from '../src/grammar-gloss.js';
import {completeUnannotatedKorean} from '../src/coverage.js';
import {applyGaruLemmaGlosses} from '../src/lemma-lookup.js';
import {COMMON_GLOSSARY} from '../src/glossary.js';
import {fillDictionaryGlosses,LOCAL_DICTIONARY} from '../src/krdict.js';
import {selectLineGlosses} from '../src/sense-selection.js';
import {recoverAttestedInflections} from '../src/inflection-recovery.js';
import {readFileSync,existsSync} from 'node:fs';
const graph='public/'+LOCAL_DICTIONARY+'topics-v1.json';
const lexicon=existsSync(graph)?JSON.parse(readFileSync(graph,'utf8')).lexicon:null;
const hanja=new Map(Object.entries(JSON.parse(readFileSync('public/hanja-dict.json','utf8'))));
export async function runPanel(cases,contexts,{joinLines=false,topics=lexicon,fetcher=releasedShard,maxShards}={}){
 const tokens=cases.map(c=>c.tokens);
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
 await recoverAttestedInflections(input,contexts,{fetcher,maxShards});
 const metrics=await fillDictionaryGlosses(input,{fetcher,joinLines,contexts,morphologies:tokens});
 assert.equal(metrics.failed,0);
 return selectLineGlosses(input,contexts,{joinLines,topics});
}
