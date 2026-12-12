import test from 'node:test';
import assert from 'node:assert/strict';
import {usageProfiles} from '../src/usage-profile.js';
import {usageDecision,exampleFeatures,neuralScore} from '../src/example-features.js';
import weights from '../src/usage-weights.json' with {type:'json'};
import {selectLineGlosses} from '../src/sense-selection.js';
import {displayAnnotation} from '../src/contextual-meaning.js';
import {dictionaryDetail} from '../src/word-details.js';

const noun=(entryId,label,level,examples=[])=>({id:entryId+'-1',entryId,level,pos:'명사',labels:[label],examples});
const senses=[noun('A','國歌',undefined,['모두 국가를 불렀다.']),noun('B','國家','3급')];
const word={text:'국가',gloss:'國歌',translationSource:'KRDICT',type:'ambiguous',
 dictionaryEvidence:{pos:'NNG',lemma:'국가',source:'새로운 국가',senses}};
const choose=(p,context='',before=[],topics={})=>selectLineGlosses([[...before,p]],[{text:context}],{topics})[0].at(-1);
const withEvidence=(p,overrides)=>({...p,dictionaryEvidence:{...p.dictionaryEvidence,...overrides}});
test('a grade tiebreak needs a unique entry and preserves the original label and matching details',async()=>{
 const result=choose(word);
 assert.equal(result.gloss,'國歌');
 assert.equal(displayAnnotation(result),'國家');
 assert.equal(result.semantic.reason,'grade');
 assert.equal((await dictionaryDetail(result)).id,'B-1');
 for(const override of [
  {source:'국가를 불렀다'},{source:'국가 국가'},
  {preference:{strong:true}},{senses:[...senses,noun('C','別義','3급')]},
  {senses:[senses[0],noun('D','罕見','6급')]}
 ])assert.equal(choose(withEvidence(word,override)).semantic,undefined);
 assert.equal(displayAnnotation(choose(result,'全體唱國歌')),'國歌');
 assert.equal(displayAnnotation(choose({...result,source:'custom',gloss:'我的修正'})),'我的修正');
});
const verb=(label,pattern,examples)=>({id:label,labels:[label],pos:'동사',examples,pattern});
const write=verb('寫','1이 2를 쓰다',['편지를 썼다']);
const wear=verb('戴','1이 2를 쓰다',['그는 모자를 쓴다']);
const frame={anchor:'모자',surface:'모자를',continued:false};
const target={text:'쓰고',gloss:'苦',type:'native',dictionaryEvidence:{
 lemma:'쓰다',pos:'VV',source:'모자를 쓰고',frame,senses:[write,wear,verb('戴','1이 2를 쓰다',[])]}};
test('a unique object use can recover a shared gloss without changing the stored sense',async()=>{
 const selected=choose(target);
 assert.equal(displayAnnotation(selected),'戴');
 assert.equal(selected.semantic.reason,'object');
 assert.equal((await dictionaryDetail(selected)).example,'그는 모자를 쓴다');
 assert.equal(choose(selected,'這份工作很苦').semantic,undefined);
 for(const override of [
  {frame:{...frame,continued:true}},{frame:{...frame,surface:'모자가'}},
  {senses:[write,{...wear,pattern:'1이 쓰다'}]},
  {senses:[write,wear,{...write,examples:wear.examples}]},{preference:{strong:true,sense:write}}
 ])assert.equal(choose(withEvidence(target,override)).semantic,undefined);
});
test('compound matches do not displace an already compatible transitive reading',()=>{
 const p=withEvidence(target,{frame:{anchor:'공',surface:'공을'},senses:[write,verb('踢','1이 2를 차다',['축구공을 찼다'])]});
 assert.equal(displayAnnotation(choose(p)),'踢');
 assert.equal(displayAnnotation(choose({...p,gloss:'寫'})),'寫');
});
test('noun examples link a predicate only through a complete pair and a distinctive shared term',()=>{
 const sing={...verb('唱','1이 2를 부르다',[]),definition:'노래하다'};
 const nounPart=withEvidence(word,{senses:[{...senses[0],definition:'노래'},senses[1]]});
 const p={text:'불렀다',gloss:'飽',type:'native',dictionaryEvidence:{pos:'VV',lemma:'부르다',frame:{anchor:'국가',surface:'국가를'},senses:[write,sing]}};
 const topics={노래:[4]};
 assert.equal(displayAnnotation(choose(p,'',[nounPart],topics)),'唱');
 assert.equal(choose(p,'',[nounPart],{노래:[1]}).semantic,undefined);
 assert.equal(choose({...p,text:'불렀'},'',[nounPart],topics).semantic,undefined);
 assert.equal(choose(p,'',[nounPart,nounPart],topics).semantic,undefined);
});
test('irregular forms and case patterns contribute to finite scores independently of labels and order',()=>{
 const a={...verb('輕','1이 가볍다',['짐이 가벼운 날']),forms:['가벼운'],pos:'형용사'};
 const b={...a,labels:['隨便'],pattern:'1이 2를 가볍다',examples:['말을 가볍게 한다']};
 const sample='짐이 가벼운 하루';
 const profile=usageProfiles([a,b],'가볍다',sample);
 assert.equal(profile[0][6],1);
 assert.equal(usageProfiles([{...a,forms:[]}],'가볍다',sample)[0][6],0);
 assert.equal(usageProfiles([a,b],'가볍다','말을 가볍게 했다')[1][36],1);
 const features=exampleFeatures([a,b],'가볍다',sample)[0].features.concat(profile[0]);
 assert.equal(features.length,144);
 assert.ok(weights[0].every(row=>row.length===features.length));
 assert.ok(weights.flat(2).every(Number.isFinite));
 assert.ok(Number.isFinite(neuralScore(features,weights)));
 const d=usageDecision([a,b],'가볍다',sample,'隨便');
 assert.deepEqual(d,usageDecision([b,a],'가볍다',sample,'隨便'));
 assert.equal(d.sense,a);
 assert.equal(usageDecision([a,b],'가볍다',sample,'未知').advantage,0);
});
