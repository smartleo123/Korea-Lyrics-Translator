import test from 'node:test';
import assert from 'node:assert/strict';
import {rankKoreanSenses} from '../src/korean-sense.js';
import {phraseEvidence,senseOptions} from '../src/sense-selection.js';
const tr=[[['雪','白色冰晶']],[['眼睛','視覺器官']]];
const core=[{s:[{d:'하늘에서 내리는 얼음',ex:['하얀 눈이 내린다']}]},{s:[{d:'얼굴에 있는 기관',ex:['눈을 감고 잠을 잔다']}]}];
const rank=(source,context='',entries=core)=>rankKoreanSenses(tr,entries,'눈',source,x=>x,context,'雪',phraseEvidence,senseOptions);
test('Korean examples can distinguish senses when Chinese context is missing',()=>assert.equal(rank('눈을 감고 잠을 자요'),'眼睛'));
test('mismatched dictionary groups never get silently paired',()=>assert.equal(rank('눈을 감고 잠을 자요','',core.slice(0,1)),'雪'));
test('strong Chinese evidence survives weak Korean overlap',()=>assert.equal(rank('눈을 감고 잠을 자요','白雪'),'雪'));

test("Chinese dictionary definitions retain evidence when label synonyms differ",()=>{
 const tr2=[[["清晰","明晰明确"]],[["聰慧","聰明伶俐"]]];
 const core2=[{s:[{d:"분명하다",ex:[]}]},{s:[{d:"영리하다",ex:[]}]}];
 assert.equal(rankKoreanSenses(tr2,core2,"똑똑하다","아이가 똑똑해요",x=>x,"孩子很聰明","聰慧",phraseEvidence,senseOptions),"聰慧");
});

test("dictionary POS filters adjective homograph from verb",()=>{
 const tr3=[[["苦","味道苦"]],[["寫","記錄"]]];
 const core3=[{p:"형용사",s:[{d:"맛이 쓰다"}]},{p:"동사",s:[{d:"글을 쓰다"}]}];
 assert.equal(rankKoreanSenses(tr3,core3,"쓰다","글을 써요",x=>x,"","苦",phraseEvidence,senseOptions,{pos:"VV",roots:["글"]}),"寫");
});

test("strong semantic evidence survives incorrect analyzer POS",()=>{
 const tr3=[[["苦","味道苦"]],[["寫","記錄"]]];
 const core3=[{p:"형용사",s:[{d:"맛이 쓰다"}]},{p:"동사",s:[{d:"글을 쓰다"}]}];
 assert.equal(rankKoreanSenses(tr3,core3,"쓰다","약이 써요",x=>x,"藥很苦","苦",phraseEvidence,senseOptions,{pos:"VV",roots:["약"]}),"苦");
});

import {rankDiscriminativeSenses,distinctDefinitionEvidence} from '../src/korean-sense.js';
test('distinctive definition bigrams outrank generic overlapping definitions',()=>{
 const translations=[[['升','向上移動']],[['漲','價格或數量上升']]];
 const core=[{p:'동사',s:[{d:'위로 움직이다'}]},{p:'동사',s:[{d:'가격이 높아지다'}]}];
 const r=rankDiscriminativeSenses(translations,core,'오르다','가격이 올랐다',x=>x,'價格上升','升',phraseEvidence,senseOptions,{pos:'VV',roots:['가격']});
 assert.equal(r,'漲');
 assert.ok(distinctDefinitionEvidence('價格或數量上升','價格上升',['向上移動'])>0);
});
test('strong multi-character literal evidence is protected from weak definition evidence',()=>{
 const translations=[[['雪花','冰晶']],[['眼睛','視覺器官']]];
 const core=[{s:[{d:'하늘에서 내린다'}]},{s:[{d:'눈을 감고 잔다'}]}];
 assert.equal(rankDiscriminativeSenses(translations,core,'눈','눈을 감고 잔다',x=>x,'雪花飄落','雪花',phraseEvidence,senseOptions),'雪花');
});
test('same sense retains literal synonym rather than picking a different sense',()=>{
 const translations=[[['隊，行列','人排隊']],[['排','數排的單位']]];
 const core=[{s:[{d:'사람들이 줄을 서다'}]},{s:[{d:'수량 단위'}]}];
 assert.equal(rankDiscriminativeSenses(translations,core,'줄','사람들이 줄을 섰다',x=>x,'人們排隊','隊',phraseEvidence,senseOptions,{roots:['사람']}),'隊');
});

import {objectFrameEvidence} from '../src/korean-sense.js';
test('explicit local object distinguishes transitive and intransitive dictionary frames',()=>{
 const t=[{text:'천',pos:'NNG',start:0,end:1},{text:'을',pos:'JKO',start:1,end:2},{text:'마르',pos:'VV',start:3,end:5}];
 assert.equal(objectFrameEvidence('마르다',t,'1이 2를 마르다'),1);
 assert.equal(objectFrameEvidence('마르다',t,'1이 마르다'),-1);
 assert.equal(objectFrameEvidence('마르다',t.slice(2),'1이 2를 마르다'),0);
 assert.equal(objectFrameEvidence('마르다',t,''),0);
});
test('object marker in a different predicate clause or repeated target supplies no evidence',()=>{
 const t=[{text:'천',pos:'NNG',start:0,end:1},{text:'을',pos:'JKO',start:1,end:2},{text:'보',pos:'VV',start:3,end:4},{text:'마르',pos:'VV',start:6,end:8}];
 assert.equal(objectFrameEvidence('마르다',t,'1이 2를 마르다'),0);
 assert.equal(objectFrameEvidence('마르다',[...t,{text:'마르',pos:'VV',start:10,end:12}],'1이 2를 마르다'),0);
});
