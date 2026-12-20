import test from 'node:test';
import assert from 'node:assert/strict';
import {argumentFrame,attestedFrame,specificPredicate} from '../src/predicate-context.js';
import {selectLineGlosses} from '../src/sense-selection.js';
import {displayAnnotation} from '../src/contextual-meaning.js';
import {exampleFeatures,exampleWeights} from '../src/example-features.js';
import {labelMatch} from '../benchmark/synonym-score.mjs';

const noun={text:'못',pos:'NNG',start:4,end:5},particle={text:'을',pos:'JKO',start:5,end:6};
const predicate={text:'박',pos:'VV',start:0,end:1};
const frame=(prev='가슴에 못을',after='박았어',tokens=[predicate],join=true)=>
 argumentFrame('박다','VV',1,[prev,after],[[noun,particle],tokens],join);

test('argument evidence is local, bounded and explicitly enabled',()=>{
 assert.deepEqual(frame(),{surface:'못을',anchor:'못',continued:true,phrase:'가슴에 못을'});
 assert.equal(frame('옛날 이야기. 내 가슴에 못을').phrase,'내 가슴에 못을');
 assert.equal(frame('내 가슴에 못을  ').surface,'못을');
 assert.equal(frame('가슴에 못을','박았어',[predicate],false),null);
 for(const prev of ['',' ','못을.','못을!','못을,','못을 🎵','못을 [Chorus]','나사못을'])assert.equal(frame(prev),null);
 assert.equal(frame('가슴에 못을','박고 박아',[predicate,predicate]),null);
 assert.equal(frame('가슴에 못을','♪ 박아',[{...predicate,start:2}]),null);
 assert.equal(argumentFrame('박다','VV',1,['못을','박았어'],[[noun,{...particle,pos:'JX'}],[predicate]],true),null);
 assert.equal(argumentFrame('박다','VV',0,['박았어'],[[predicate]],true),null);
});
test('a local marked argument can have one adverb before its predicate',()=>{
 const tokens=[noun,particle,{text:'꼭',pos:'MAG',start:7,end:8},{...predicate,start:9,end:10}];
 const found=argumentFrame('박다','VV',0,['가슴에 못을 꼭 박아'],[tokens]);
 assert.equal(found.continued,false);
 assert.equal(found.surface,'못을');
 assert.equal(argumentFrame('박다','VV',0,['가슴에 못을,꼭 박아'],[tokens]),null);
});
test('an exact noun-case and verb frame must distinguish one sense',()=>{
 const hit={examples:['벽에 못을 박았다.']},other={examples:['못이 박혔다.','못을, 박았다.','못을 꺼냈다.']};
 assert.equal(attestedFrame([hit,other],frame(),'박'),hit);
 assert.equal(attestedFrame([hit,{...hit}],frame(),'박'),null);
 assert.equal(attestedFrame([other],frame(),'박'),null);
});
test('a split idiom keeps separate lines, respects corrections and stops at a blank line',()=>{
 const p={text:'박았어',lemma:'박다',lexicalPos:'VV',gloss:'釘',dictionaryEvidence:{frame:frame()}};
 const before=[{text:'가슴에 못을'}];
 const join=lines=>selectLineGlosses(lines,[],{joinLines:true});
 const lines=join([before,[p]]);
 assert.deepEqual(lines.map(l=>l.map(x=>x.text).join('')),['가슴에 못을','박았어']);
 assert.equal(displayAnnotation(lines[1][0]),'傷透心');
 assert.equal(displayAnnotation(join([before,[],[p]])[2][0]),'釘');
 assert.equal(displayAnnotation(join([[{...before[0],source:'custom'}],[p]])[1][0]),'釘');
 assert.equal(displayAnnotation(join([before,[{...p,source:'custom',gloss:'自訂'}]])[1][0]),'自訂');
});
test('sparse vectors stay finite on empty text and partial Korean inflections',()=>{
 const s={examples:['', '나무를 심었다'],definition:'나무를 심다'};
 for(const q of ['','나무를 심자','🎵']){
  const [{features}]=exampleFeatures([s],'심다',q);
  assert.equal(features.length,exampleWeights.length);
  assert.ok(features.every(n=>Number.isFinite(n)&&n>=0&&n<=3));
 }
});
test('synonym diagnostics require unique ownership of both labels and preserve exact matches',()=>{
 const senses=[{labels:['樹','樹木','木']},{labels:['木','木材']}];
 assert.equal(labelMatch(senses,['樹'],'樹木'),'synonym');
 assert.equal(labelMatch(senses,['樹'],'樹林'),'unresolved');
 assert.equal(labelMatch(senses,['樹'],'木材'),'other');
 assert.equal(labelMatch(senses,['樹'],'木'),'unresolved');
 assert.equal(labelMatch(senses,['木'],'樹木'),'unresolved');
 assert.equal(labelMatch(senses,['木'],'木'),'exact');
 assert.equal(labelMatch(senses,['木'],''),'missing');
});
test('a split connective needs the complete idiom prefix and never crosses independent samples',()=>{
 const pred={text:'닿았어',lemma:'닿다',lexicalPos:'VV',gloss:'碰到'};
 const prev=[{text:'가슴에 와'}];
 const run=(before,after=[pred])=>selectLineGlosses([before,after],[],{joinLines:true})[1][0];
 assert.equal(displayAnnotation(run(prev)),'感人肺腑');
 assert.equal(run(prev).idiom.continued,true);
 assert.equal(selectLineGlosses([prev,[pred]])[1][0].idiom,undefined);
 for(const text of ['가슴에 와.','와','가슴에만 와','가슴에, 와','가슴에 와 🎵','']){
  assert.equal(run([{text}]).idiom,undefined);
 }
 assert.equal(run(prev,[pred,{text:' '},{...pred}]).idiom,undefined);
 assert.equal(run([{text:'가슴에 와',source:'custom'}]).idiom,undefined);
 assert.equal(run(prev,[{...pred,source:'custom'}]).idiom,undefined);
});

test('marked arguments of repeated verbs stay local, including after emoji',()=>{
 const source='🎵 끈을 풀고 문제를 풀어';
 const tokens=[
  ['끈','NNG',2,3],['을','JKO',3,4],['풀','VV',5,6],['고','EC',6,7],
  ['문제','NNG',8,10],['를','JKO',10,11],['풀','VV',12,13]
 ].map(([text,pos,start,end])=>({text,pos,start,end}));
 const at=offset=>argumentFrame('풀다','VV',0,[source],[tokens],false,offset);
 assert.equal(at(5).surface,'끈을');
 assert.equal(at(12).surface,'문제를');
 assert.equal(at(11),null);
 assert.equal(at(undefined),null);
 const senses=[
  {labels:['解開','鬆綁'],examples:['매듭의 끈을 풀었다.']},
  {labels:['解開','解答'],examples:['그 문제를 풀고 있다.']}
 ];
 const pick=offset=>specificPredicate({frame:at(offset),pos:'VV',lemma:'풀다'},senses,'解開');
 assert.equal(pick(5).label,'鬆綁');
 assert.equal(pick(12).label,'解答');
});

test('past contractions need a unique attested pair and must not cross punctuation',()=>{
 const e={lemma:'가다',pos:'VV',frame:{surface:'금이'}};
 const travel={labels:['去'],examples:['학교에 갔다.']};
 const crack={labels:['有','出現'],examples:['유리에 금이 갔다.']};
 const sound={labels:['有','能聽到'],examples:['신호가 간다.']};
 const pick=(other,extra={})=>specificPredicate({...e,...extra},[travel,other,sound],'去');
 assert.equal(pick(crack).label,'出現');
 assert.equal(pick(crack,{preference:{strong:true,sense:travel}}),null);
 assert.equal(pick(crack,{frame:{surface:'금이',continued:true}}),null);
 for(const text of ['금이, 갔다.','금이. 갔다.','갔다 금이','소금이 갔다.','금이 잘 갔다.','금이 가짜다.'])
  assert.equal(pick({...crack,examples:[text]}),null);
 assert.equal(specificPredicate(e,[travel,crack,{...sound,examples:crack.examples}],'去'),null);
});

test('a meaning shared by multiple senses is narrowed only with sufficient independent evidence',()=>{
 const literal={labels:['流','流淌']},time={labels:['流','流逝']};
 const pick=margin=>specificPredicate({lemma:'흐르다',pos:'VV',preference:{sense:time,margin}},[literal,time],'流');
 assert.equal(pick(.1),null);
 assert.equal(pick(1.2).label,'流逝');
});
