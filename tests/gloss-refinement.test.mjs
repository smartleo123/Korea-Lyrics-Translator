import test from 'node:test';
import assert from 'node:assert/strict';
import {predicateAnchor,refineGloss,supplementGloss} from '../src/gloss-refinement.js';
import {resolveHomograph} from '../src/context-ranker.js';
import {rankStoredDictionary} from '../src/dictionary-evidence.js';
import {DICTIONARY_REVISION} from '../src/krdict.js';
import data from '../src/gloss-links.json' with {type:'json'};

test('collocations use the released dictionary and only the adjacent argument',()=>{
 assert.equal(data.revision,DICTIONARY_REVISION);
 const noun={text:'학교',pos:'NNG'},particle={text:'에',pos:'JKB'},verb={text:'가',pos:'VV'};
 const anchor=tokens=>predicateAnchor('가다','VV',tokens);
 assert.equal(anchor([noun,particle,verb]),'학교');
 assert.equal(anchor([noun,particle,{text:',',pos:'SP'},verb]),'');
 assert.equal(anchor([noun,particle,verb,verb]),null);
 assert.equal(anchor([noun,particle]),null);
});
test('a shared dictionary predicate requires the corresponding Korean argument',()=>{
 const evidence={lemma:'가다',pos:'VV',anchor:'학교'};
 assert.equal(refineGloss('上','我上學',evidence),'上學');
 assert.equal(refineGloss('上','我上學',{...evidence,anchor:'시장'}),'');
 assert.equal(refineGloss('上','上，學',{...evidence}),'');
 assert.equal(refineGloss('上學','上學',evidence),'');
});
test('Chinese object evidence is required for partial Wiktionary matches',()=>{
 const evidence={lemma:'타다',pos:'VV',anchor:'택시'};
 assert.deepEqual(supplementGloss('乘','搭計程車',evidence),{gloss:'搭乘',provider:'Wiktionary-context'});
 assert.equal(supplementGloss('乘','搭帳篷',evidence).gloss,'乘');
 assert.equal(supplementGloss('乘','搭，計程車',evidence).gloss,'乘');
});
test('edited translations recompute the inferred gloss and reset provenance',()=>{
 const word={gloss:'上',dictionaryEvidence:{lemma:'가다',pos:'VV',anchor:'학교',context:'',normalize:x=>x,options:[{label:'上',description:''}]}};
 const updated=rankStoredDictionary(word,'今天上學');
 assert.equal(updated.gloss,'上學');
 assert.equal(updated.translationSource,'KRDICT-context');
 const restored=rankStoredDictionary(updated,'');
 assert.equal(restored.gloss,'上');
 assert.equal(restored.translationSource,'KRDICT');
});
test('one original spelling can have a contextual translation without a change of origin',()=>{
 const evidence={hanja:'精神',normalize:x=>x,senses:[{entryId:1,pos:'명사',labels:['精神','意識']}]};
 const picked=resolveHomograph({},evidence,'失去意識');
 assert.equal(picked.type,'hanja');
 assert.equal(picked.gloss,'意識');
 assert.equal(picked.dictionaryEvidence.hanja,'精神');
 assert.equal(resolveHomograph(picked,evidence,'精神與意識').gloss,'精神');
});
test('Chinese character conversion requires semantic evidence in the same definition',()=>{
 const evidence={lemma:'마르다',pos:'VV',anchor:'',senses:[{labels:['幹'],description:'水分消失'}]};
 assert.equal(refineGloss('剪','還沒乾',evidence),'乾');
 assert.equal(refineGloss('剪','還沒乾',{...evidence,senses:[{labels:['幹'],description:'從事工作'}]}),'');
 assert.equal(refineGloss('剪','還沒乾',{...evidence,anchor:null}),'');
});
test('corroborating noun modifier must not disambiguate a competing definition',()=>{
 const a={labels:['紋路'],definition:'매끄러운 표면',description:'物體表面光滑'},b={labels:['時間'],definition:'때',description:'某段時間'};
 const evidence={lemma:'결',pos:'NNG',source:'매끄러운 결',senses:[a,b]};
 assert.equal(refineGloss('時間','表面',evidence),'紋路');
 assert.equal(refineGloss('時間','表面',{...evidence,senses:[a,{...b,definition:a.definition}]}),'');
 assert.equal(refineGloss('時間','沒有線索',evidence),'');
});
