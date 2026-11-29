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
