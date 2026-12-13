import test from 'node:test';
import assert from 'node:assert/strict';
import {e5Candidate,e5Decision} from '../src/e5-sense.js';
import {scoreTasks,verified} from '../src/e5-encoder.js';

const first={id:'1',pos:'명사',definition:'물 위를 다니는 것',labels:['船','工具'],examples:['배를 타다']};
const second={id:'2',pos:'명사',definition:'과일의 하나',labels:['工具','梨'],examples:['배를 먹다']};
const evidence={pos:'NNG',source:'배를 깎다',lemma:'배',senses:[first,second]};
const part={text:'배를',gloss:'船',dictionaryEvidence:evidence};

test('E5 receives only Korean evidence and returns one unambiguous dictionary label',()=>{
 const c=e5Candidate(part,'這句沒有直譯');
 assert.deepEqual(c.task,{query:'query: 배 | 배를 깎다',passages:[
  'passage: 배 | 물 위를 다니는 것 배를 타다','passage: 배 | 과일의 하나 배를 먹다'
 ]});
 assert.equal(e5Decision(c,[.80,.84]).gloss,'梨');
 assert.equal(e5Decision(c,[.80,.84]).id,'2');
 for(const row of [[.80,.82],[.82,.82],[.87,.82],[1,.4,0],[0,NaN],[0,2],[]])
  assert.equal(e5Decision(c,row),null);
 const shared=e5Candidate({...part,gloss:'工具'});
 assert.equal(e5Decision(shared,[.80,.82]).gloss,'梨');
 assert.equal(e5Decision(shared,[.80,.81]),null);
});
test('locked readings, explicit translations, single words and ambiguous output are protected',()=>{
 for(const lock of [{source:'custom'},{source:'grammar-evidence'},{type:'loan'},{semantic:{reason:'object'}},
  {translationSource:'Wiktionary'},{idiom:{show:true}},{unverifiedGloss:true}]){
  assert.equal(e5Candidate({...part,...lock}),null);
 }
 for(const lock of [{frame:{continued:true}},{preference:{strong:true}},{fragment:true},{source:'배'},
  {senses:[first]},{senses:[first,{...second,labels:['工具']}]}]){
  assert.equal(e5Candidate({...part,dictionaryEvidence:{...evidence,...lock}}),null);
 }
 assert.equal(e5Candidate(part,'乘船'),null);
 assert.equal(e5Candidate(part,'這個工具'),null);
});
test('duplicate lines share embeddings only within a single run and corrupt downloads are rejected',async()=>{
 const task=e5Candidate(part).task;
 let count=0;
 const encode=async text=>{count++;return text.includes('물 위')?[0,1]:[1,0];};
 assert.deepEqual(await scoreTasks([task,task],encode),[[0,1],[0,1]]);
 assert.equal(count,3);
 await scoreTasks([task],encode);
 assert.equal(count,6);
 await assert.rejects(verified('model_quantized.onnx',new Uint8Array([1,2,3])));
});
