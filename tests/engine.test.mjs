import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyHeadword,segmentByOffsets,annotateSpan,annotateLine} from '../src/engine.js';
const hanja=new Map([['용서',['容恕']],['사고',['事故','思考']],['사랑',['思想']],['감각',['感覺']],['마비',['麻痺']]]);
const curated={사랑:{type:'native',gloss:'愛'},왜:{type:'native',gloss:'為什麼'}};
test('known Hanja, ambiguous Hanja and native overrides',()=>{
 assert.equal(classifyHeadword('용서','NNG',hanja).type,'hanja');
 assert.equal(classifyHeadword('사고','NNG',hanja).type,'ambiguous');
 assert.equal(classifyHeadword('사랑','NNG',hanja,curated).type,'native');
});
test('normal lexical nouns, verbs and particles are not wrongly marked unknown',()=>{
 for(const [word,pos] of [['처음','NNG'],['만나다','VV'],['슬픈','VA'],['너','NP'],['는','JX'],['아','EC'],['아픔','NNG']]){
  const a=classifyHeadword(word,pos,hanja,curated);
  assert.equal(a.type,'native',word+' / '+pos);
 }
});
test('grammar POS overrides accidental Hanja homophones',()=>{
 assert.equal(classifyHeadword('수','NNB',new Map([['수',['數']]])).type,'native');
 assert.equal(classifyHeadword('가','JKS',new Map([['가',['家']]])).type,'native');
});
test('correctly color suffix on Hanja nouns',()=>{
 const result=annotateSpan({surface:'감각도',morphs:[{text:'감각',pos:'NNG'}]},hanja,curated);
 assert.deepEqual(result.map(x=>x.type),['hanja','native']);
 assert.equal(result.map(x=>x.text).join(''),'감각도');
});
test('does not invent Hanja for ordinary Hangul unknown noun',()=>{
 const result=annotateSpan({surface:'초라해진',morphs:[{text:'초라',pos:'VA'}]},hanja,curated);
 assert.equal(result[0].type,'native');
});
test('preserves exact original lyrics without replacing inferred lemmas',()=>{
 const s='용서 못 해! 🥰';
 const spans=segmentByOffsets(s,[{start:0,end:2,text:'용서',pos:'NNG'},{start:3,end:4,text:'못',pos:'MAG'},{start:5,end:6,text:'하',pos:'VV'}]);
 assert.equal(spans.map(x=>x.surface).join(''),s);
 assert.equal(annotateLine(s,[{start:0,end:2,text:'용서',pos:'NNG'}],hanja,curated).map(x=>x.text).join(''),s);
});
test('unknown unrelated text retains clear separation from confirmed Hanja',()=>{
 const parts=annotateLine('용서 가자', [{start:0,end:2,text:'용서',pos:'NNG'},{start:3,end:5,text:'가',pos:'VV'}],hanja,curated);
 assert.equal(parts.map(x=>x.text).join(''),'용서 가자');
 assert.equal(parts[0].type,'hanja');
});

test('inflected verbs never inherit accidental Hanja homographs',()=>{
 const dict=new Map([['지샌',['智善']],['밤',['夜']],['감각',['感覺']]]);
 assert.equal(classifyHeadword('지샌','VV',dict).type,'native');
 assert.equal(classifyHeadword('지샌',undefined,dict).type,'unknown');
 assert.equal(classifyHeadword('감각','NNG',dict).type,'hanja');
 const parts=annotateSpan({surface:'지샌',morphs:[{text:'지새',pos:'VV'},{text:'ㄴ',pos:'ETM'}]},dict);
 assert.equal(parts.some(p=>p.type==='hanja'),false);
});

test('Garu predicate evidence outranks a seeded Hanja homograph',()=>{
 const override={지샌:{type:'hanja',gloss:'智善',source:'seed'}};
 const parts=annotateSpan({surface:'지샌',morphs:[{text:'지새',pos:'VV'},{text:'ㄴ',pos:'ETM'}]},hanja,override);
 assert.equal(parts[0].type,'native');
});
test('explicit user corrections still take priority',()=>{
 const override={지샌:{type:'hanja',gloss:'自訂詞源',source:'custom'}};
 const parts=annotateSpan({surface:'지샌',morphs:[{text:'지새',pos:'VV'}]},hanja,override);
 assert.equal(parts[0].gloss,'自訂詞源');
});

test("a noun followed by an attested particle is not mislabeled using a full-form homograph",()=>{
 const dict=new Map([["음악",["音樂"]],["음악도",["音樂徒"]]]);
 const parts=annotateSpan({surface:"음악도",morphs:[{text:"음악",pos:"NNG"},{text:"도",pos:"JX"}]},dict);
 assert.equal(parts[0].text,"음악");
 assert.equal(parts[0].gloss,"音樂");
 assert.equal(parts[1].text,"도");
 assert.equal(parts.map(p=>p.text).join(""),"음악도");
});
test("Object.prototype property names never collide with curated overrides",()=>{
 const result=classifyHeadword("constructor","SL",hanja,curated);
 assert.equal(result.type,"loan");
 assert.equal(result.source,"pos");
 const spanResult=annotateSpan({surface:"toString",morphs:[]},hanja,curated);
 assert.equal(spanResult[0].type,"loan");
});
test("custom user overrides apply to Latin loanwords",()=>{
 const override={like:{type:"loan",gloss:"喜歡",source:"custom"}};
 const parts=annotateSpan({surface:"like",morphs:[]},hanja,override);
 assert.equal(parts[0].type,"loan");
 assert.equal(parts[0].gloss,"喜歡");
 assert.equal(parts[0].source,"custom");
});
test("mixed Latin+Hangul tokens separate English loanwords from Korean nouns and particles",()=>{
 const routine=annotateSpan({surface:"Routine도",morphs:[{text:"Routine",pos:"SL"},{text:"도",pos:"JX"}]},hanja,curated);
 assert.deepEqual(routine.map(p=>[p.text,p.type]),[["Routine","loan"],["도","native"]]);
 assert.equal(routine[1].source,"grammar");

 const attitude=annotateSpan({surface:"attitude까지",morphs:[{text:"attitude",pos:"SL"},{text:"까지",pos:"JX"}]},hanja,curated);
 assert.deepEqual(attitude.map(p=>[p.text,p.type]),[["attitude","loan"],["까지","native"]]);
 assert.equal(attitude[1].gloss,"到／甚至");

 const npole=annotateSpan({surface:"N극",morphs:[{text:"N",pos:"SL"},{text:"극",pos:"NNG"}]},hanja,curated);
 assert.deepEqual(npole.map(p=>[p.text,p.type]),[["N","loan"],["극","native"]]);

 const spole=annotateSpan({surface:"S극같이",morphs:[{text:"S",pos:"SL"},{text:"극",pos:"NNG"},{text:"같이",pos:"JKB"}]},hanja,curated);
 assert.deepEqual(spole.map(p=>[p.text,p.type]),[["S","loan"],["극","native"],["같이","native"]]);
 assert.equal(spole[2].gloss,"像");

 // Standalone adverb 같이 must not be mislabeled as the noun-suffix postposition 像.
 const adverb=annotateSpan({surface:"같이",morphs:[{text:"같이",pos:"MAG"}]},hanja,curated);
 assert.equal(adverb.length,1);
 assert.equal(adverb[0].gloss,"");
});

test('overlapping morphology spans retain all evidence and preserve original surface',()=>{
 const source='봤어!';
 const spans=segmentByOffsets(source,[{text:'보',pos:'VV',start:0,end:1},{text:'었',pos:'EP',start:0,end:2},{text:'어',pos:'EF',start:1,end:2}]);
 assert.equal(spans.map(x=>x.surface).join(''),source);
 assert.equal(spans[0].morphs.length,3);
});

test("standalone analyzed postpositions keep their meaning and bare endings are not lexical words",()=>{
 const parts=annotateLine("열까지",[{text:"열",pos:"NR",start:0,end:1},{text:"까지",pos:"JX",start:1,end:3}],new Map([["까지",["開"]]]));
 assert.equal(parts[1].source,"grammar-evidence");
 assert.equal(parts[1].gloss,"到／甚至");
 const ending=annotateSpan({surface:"고",morphs:[{text:"고",pos:"EC"}]},new Map([["고",["高"]]]));
 assert.equal(ending[0].source,"grammar");
 assert.equal(ending[0].gloss,"");
});
