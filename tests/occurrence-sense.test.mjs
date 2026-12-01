import test from 'node:test';
import assert from 'node:assert/strict';
import {localizedRoots,rankOccurrenceSenses} from '../src/occurrence-sense.js';
import {phraseEvidence,senseOptions} from '../src/sense-selection.js';
const tr=[[['距離','兩地之間的長度']],[['大街','城市中的道路']]];
const core=[{p:'명사',s:[{d:'두 곳 사이의 길이',ex:['거리가 멀다']}]},{p:'명사',s:[{d:'사람들이 다니는 길',ex:['거리에서 사람이 걷는다']}]}];
const tokens=[{text:'거리',pos:'NNG',start:0,end:2},{text:'사람',pos:'NNG',start:4,end:6},{text:'걷',pos:'VV',start:8,end:9}];
const rank=(context,opts={})=>rankOccurrenceSenses(tr,core,'거리','거리에서 사람이 걷는다',x=>x,context,'距離',phraseEvidence,senseOptions,{pos:'NNG',tokens,...opts});
test('distinct local Korean and definition evidence can recover an attested sense',()=>assert.equal(rank('人在道路上行走').gloss,'大街'));
test('protects a strong existing literal label',()=>assert.equal(rank('距離很遠').gloss,'距離'));
test('repeated target without an occurrence offset does not borrow another occurrence',()=>assert.equal(rank('人在道路上行走',{tokens:[...tokens,{text:'거리',pos:'NNG',start:12,end:14}]}).reason,'ambiguous-target'));
test('explicit target offset and clause boundaries exclude unrelated lexical roots',()=>{
 const t=[...tokens,{text:'고',pos:'EC',start:9,end:10},{text:'거리',pos:'NNG',start:12,end:14},{text:'멀',pos:'VA',start:15,end:16}];
 assert.deepEqual(localizedRoots('', '거리',t,12),['멀']);
 assert.deepEqual(localizedRoots('', '거리',t,0),['사람','걷']);
});
test('no aligned Korean dictionary retains baseline',()=>assert.equal(rankOccurrenceSenses(tr,[], '거리','',x=>x,'道路','距離',phraseEvidence,senseOptions,{tokens}).reason,'unaligned'));
test('single character inside a longer Chinese word is not enough to change the sense',()=>{
 const t=[[['雪','冰晶']],[['眼','視覺器官']]];
 const c=[{p:'명사',s:[{d:'하늘'}]},{p:'명사',s:[{d:'얼굴'}]}];
 const o=rankOccurrenceSenses(t,c,'눈','눈',x=>x,'眼鏡','雪',phraseEvidence,senseOptions,{tokens:[{text:'눈',pos:'NNG',start:0,end:1}]});
 assert.equal(o.gloss,'雪');
});

test('noun ending in 다 is not truncated like a predicate lemma',()=>{
 const t=[{text:'바다',pos:'NNG',start:0,end:2},{text:'파도',pos:'NNG',start:3,end:5}];
 assert.deepEqual(localizedRoots('바다 파도','바다',t),['파도']);
});
