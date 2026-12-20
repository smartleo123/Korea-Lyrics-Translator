import test from 'node:test';
import assert from 'node:assert/strict';
import {e5Candidate,e5Decision,e5Features,tunedDecision} from '../src/e5-sense.js';
import {scoreTasks,verified} from '../src/e5-encoder.js';
import {projectedScorer,scoreProjection,validScoreRow} from '../src/e5-projection.js';
import weights from '../src/e5-weights.json' with {type:'json'};

const first={id:'1',pos:'명사',definition:'물 위를 다니는 것',labels:['船','工具'],examples:['배를 타다']};
const second={id:'2',pos:'명사',definition:'과일의 하나',labels:['工具','梨'],examples:['배를 먹다']};
const evidence={pos:'NNG',source:'오늘 배를 깎다',lemma:'배',senses:[first,second]};
const part={text:'배를',gloss:'船',dictionaryEvidence:evidence};

test('E5 receives only Korean evidence and returns one unambiguous dictionary label',()=>{
 const c=e5Candidate(part,'這句沒有直譯');
 assert.deepEqual(c.task,{query:'query: 배 | 오늘 배를 깎다',passages:[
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

test('E5 projection retains original cosine and scores the query against each passage',async()=>{
 const scorer=projectedScorer({scale:[2,3],bias:[1,-1]});
 const task={query:'q',passages:['p','q']};
 const encode=async text=>text==='q'?[0,1]:[1,0];
 assert.deepEqual(await scoreTasks([task],encode,undefined,scorer),[[[0,1],[1,2]]]);
 const vector=new Float32Array(384);
 vector[0]=1;
 assert.equal(weights.scale.length,384);
 assert.equal(weights.bias.length,384);
 assert.equal(weights.lexical.length,102);
 assert.ok(Object.values(weights).every(row=>row.every(Number.isFinite)));
 assert.ok(validScoreRow([scoreProjection(vector)(vector)],1));
});

test('E5 lexical channel uses only the first example and ignores Chinese labels and sense IDs',()=>{
 const features=senses=>e5Features(senses,evidence.lemma,evidence.source);
 const rows=features(evidence.senses);
 assert.ok(rows.every(row=>row.length===weights.lexical.length));
 assert.deepEqual(rows,features(evidence.senses.map(s=>({...s,labels:[],id:'x',examples:[...s.examples,evidence.source]}))));
});

test('tuned E5 breaks weak cosine ties, preserves strong fallback and rejects malformed scores',()=>{
 const c=e5Candidate(part);
 const pairs=[[.8,0],[.8,10]];
 assert.equal(e5Decision(c,[.8,.8]),null);
 assert.equal(tunedDecision(c,pairs)?.gloss,'梨');
 const reverse=e5Candidate({...part,dictionaryEvidence:{...evidence,senses:[second,first]}});
 assert.equal(tunedDecision(reverse,pairs.slice().reverse())?.gloss,'梨');
 const same=e5Candidate({...part,dictionaryEvidence:{...evidence,senses:[first,{...first,labels:['梨'],id:'2'}]}});
 assert.equal(tunedDecision(same,[[.8,0],[.8,.1]]),null);
 assert.equal(tunedDecision(same,[[.8,0],[.85,.1]])?.gloss,'梨');
 for(const row of [null,[],[1,2],[[1,2]],[[1,2],[2,3]],[[1,2],[1,NaN]],[[1,Infinity],[1,0]],[[1,2],[1]]]){
  assert.equal(tunedDecision(c,row),null);
 }
});

test('the trained head needs context before narrowing a shared translation or changing fragments',()=>{
 const row=[[.8,0],[.8,12]];
 const fragment=e5Candidate({...part,dictionaryEvidence:{...evidence,source:'배를 깎다'}});
 assert.equal(tunedDecision(fragment,row),null);
 const shared=source=>e5Candidate({...part,gloss:'工具',dictionaryEvidence:{...evidence,source}});
 assert.equal(tunedDecision(shared('아주 큰 배'),row),null);
 assert.equal(tunedDecision(shared('오늘 배를 먹다'),row)?.adapted,true);
});

test('an overt object protects a transitive verb against an incompatible learned reading',()=>{
 const verbs=[{...first,pos:'동사',pattern:'1이 2를 열다',labels:['開']},
  {...second,pos:'동사',pattern:'1이 열다',labels:['結實']}];
 const verb=source=>e5Candidate({gloss:'開',dictionaryEvidence:{source,lemma:'열다',pos:'VV',senses:verbs}});
 const row=[[.81,0],[.81,12]];
 assert.equal(tunedDecision(verb('오늘 문을 열다'),row),null);
 assert.equal(tunedDecision(verb('이제 열매가 열다'),row)?.gloss,'結實');
});

test('E5 may revisit a bare figurative label but never an evidenced or edited reading',()=>{
 const semantic={id:'1',gloss:'船',figurative:true,cues:[]};
 const word={...part,semantic};
 assert.ok(e5Candidate(word));
 assert.equal(e5Candidate(word,'自訂譯文'),null);
 for(const change of [{reason:'consensus'},{figurative:false},{gloss:'輪船'},{cues:[{term:'바다'}]}]){
  assert.equal(e5Candidate({...word,semantic:{...semantic,...change}}),null);
 }
});
