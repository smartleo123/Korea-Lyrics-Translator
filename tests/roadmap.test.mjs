import test from 'node:test';
import assert from 'node:assert/strict';
import {parseGlossary} from '../src/personal-glossary.js';
test('personal glossary round trip preserves translations and drops unrelated fields',()=>{
 const entry=parseGlossary('{"눈":{"gloss":"眼睛","type":"native","source":"external","extra":1}}');
 assert.deepEqual(entry['눈'],{gloss:'眼睛',type:'native',source:'custom'});
 assert.deepEqual(parseGlossary(JSON.stringify(entry)),entry);
});
test('malformed import is rejected as a whole',()=>{
 for(const text of ['[]','null','{"눈":{}}','{"constructor":{"type":"unknown","gloss":"x"}}'])
  assert.throws(()=>parseGlossary(text));
});
import {matchingSense} from '../src/word-details.js';
test('show an example only for a uniquely matched dictionary sense',()=>{
 const core=[{i:101,p:'명사',s:[{ex:['눈이 내린다.']},{ex:['눈이 아프다.']}]}];
 const labels=[[['雪',''],['眼睛','']]];
 assert.deepEqual(matchingSense(core,labels,'雪',x=>x),{id:'101-1',pos:'명사',example:'눈이 내린다.'});
 assert.equal(matchingSense(core,[[['雪','']]],'雪',x=>x),null);
 assert.equal(matchingSense(core,[[['雪',''],['雪','']]],'雪',x=>x),null);
});
import {orderedSample} from '../benchmark/ordered-sample.mjs';
test('song evaluation samples real neighboring lyrics without crossing breaks or known lines',()=>{
 const song='여기는 첫째\n여기는 둘째\n\n다음은 첫째\n다음은 둘째\n다음은 셋째';
 assert.deepEqual(orderedSample(song,'song-1',3),['다음은 첫째','다음은 둘째','다음은 셋째']);
 assert.deepEqual(orderedSample(song,'song-1',3,new Set(['다음은둘째'])),['여기는 첫째','여기는 둘째']);
});
