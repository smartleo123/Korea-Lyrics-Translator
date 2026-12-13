import assert from 'node:assert/strict';
import {releasedShard} from './release-dictionary.mjs';
import {annotateLine} from '../src/engine.js';
import {applyGrammarGlosses} from '../src/grammar-gloss.js';
import {completeUnannotatedKorean} from '../src/coverage.js';
import {applyGaruLemmaGlosses} from '../src/lemma-lookup.js';
import {COMMON_GLOSSARY} from '../src/glossary.js';
import {fillDictionaryGlosses,LOCAL_DICTIONARY,DICTIONARY_REVISION} from '../src/krdict.js';
import {selectLineGlosses} from '../src/sense-selection.js';
import {recoverAttestedInflections} from '../src/inflection-recovery.js';
import {readFileSync,existsSync} from 'node:fs';
import {decodeVectors,decodeAliases} from '../src/semantic-model.js';
const graph='public/'+LOCAL_DICTIONARY+'topics-v1.json';
const lexicon=existsSync(graph)?JSON.parse(readFileSync(graph,'utf8')).lexicon:null;
const mode=process.env.SEMANTIC_MODE||'both';
assert.ok(['off','ko','zh','both'].includes(mode));
function model(name,decode){
 const file='public/'+LOCAL_DICTIONARY+name+'-v1.json';
 return existsSync(file)?decode(JSON.parse(readFileSync(file)),DICTIONARY_REVISION):null;
}
export const semantics={
 vectors:['ko','both'].includes(mode)?model('vectors',decodeVectors):null,
 aliases:['zh','both'].includes(mode)?model('aliases',decodeAliases):null
};
const hanja=new Map(Object.entries(JSON.parse(readFileSync('public/hanja-dict.json','utf8'))));
export async function runPanel(cases,contexts,{joinLines=false,topics=lexicon,fetcher=releasedShard,maxShards,baseline}={}){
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
 if(baseline)baseline.push(...selectLineGlosses(input,contexts,{joinLines,topics}));
 return selectLineGlosses(input,contexts,{joinLines,topics,semantics});
}
