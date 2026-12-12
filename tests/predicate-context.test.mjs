import test from 'node:test';
import assert from 'node:assert/strict';
import {argumentFrame,attestedFrame} from '../src/predicate-context.js';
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
