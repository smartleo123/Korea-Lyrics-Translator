import test from "node:test";
import assert from "node:assert/strict";
import {lemmaFromMorphs,applyGaruLemmaGlosses} from "../src/lemma-lookup.js";
const words={가다:"去",밤:"夜晚",행복하다:"幸福",사랑하다:"愛",지새다:"熬夜"};
test("Garu verbal stem looks up a dictionary form without changing source text",()=>{
 const source=[{text:"가고",type:"native",gloss:""}];
 const result=applyGaruLemmaGlosses(source,[{text:"가",pos:"VV",start:0,end:1},{text:"고",pos:"EC",start:1,end:2}],words);
 assert.equal(result[0].text,"가고");
 assert.equal(result[0].lemma,"가다");
 assert.equal(result[0].gloss,"去");
 assert.equal(result[0].translationSource,"garu-lemma");
});
test("attested irregular surface uses analyzed stem instead of naive surface truncation",()=>{
 const result=applyGaruLemmaGlosses([{text:"지샌",type:"native",gloss:""}],
  [{text:"지새",pos:"VV",start:0,end:2},{text:"ㄴ",pos:"ETM",start:2,end:3}],words);
 assert.equal(result[0].gloss,"熬夜");
 assert.equal(result[0].text,"지샌");
});
test("nominal stems with particles reuse dictionary entry",()=>{
 const result=applyGaruLemmaGlosses([{text:"밤을",type:"native",gloss:""}],
  [{text:"밤",pos:"NNG",start:0,end:1},{text:"을",pos:"JKO",start:1,end:2}],words);
 assert.equal(result[0].gloss,"夜晚");
});
test("unknown and ambiguous analyses do not fabricate lemmas",()=>{
 assert.deepEqual(lemmaFromMorphs("아무말",[{text:"아무",pos:"NNG"},{text:"말",pos:"NNG"}],words),{lemma:"아무말",gloss:"",source:"garu-compound"});
 assert.equal(lemmaFromMorphs("간다",[{text:"가",pos:"VV"},{text:"다",pos:"NNG"}],words),null);
 assert.equal(lemmaFromMorphs("기다려",[],words),null);
});
test("dictionary and manually curated annotations are never overwritten",()=>{
 const out=applyGaruLemmaGlosses([{text:"가고",type:"native",gloss:"手動翻譯",source:"custom"}],
  [{text:"가",pos:"VV",start:0,end:1}],words);
 assert.equal(out[0].gloss,"手動翻譯");
});
test("multiple eojeols and Unicode offsets map to the right segment",()=>{
 const result=applyGaruLemmaGlosses([
  {text:"밤을",type:"native",gloss:""},
  {text:" ",type:"plain",gloss:""},
  {text:"가고",type:"native",gloss:""}
 ],[
  {text:"밤",pos:"NNG",start:0,end:1},{text:"을",pos:"JKO",start:1,end:2},
  {text:"가",pos:"VV",start:3,end:4},{text:"고",pos:"EC",start:4,end:5}
 ],words);
 assert.deepEqual(result.filter(p=>p.lemma).map(p=>p.lemma),["밤","가다"]);
});

test("unlisted but Garu-attested predicate lemma is exposed for external dictionary lookup",()=>{
 const out=applyGaruLemmaGlosses([{text:"노래했지만",type:"native",gloss:""}],
  [{text:"노래하",pos:"VV",start:0,end:3},{text:"지만",pos:"EC",start:3,end:5}],{});
 assert.equal(out[0].lemma,"노래하다");
 assert.equal(out[0].gloss,"");
 assert.equal(out[0].text,"노래했지만");
});

test("morphology from an adjacent or crossing surface cannot fabricate a lemma",()=>{
 const parts=[{text:"가",type:"native",gloss:""},{text:"고",type:"native",gloss:""}];
 const out=applyGaruLemmaGlosses(parts,[
  {text:"가",pos:"VV",start:0,end:2},
  {text:"고",pos:"EC",start:1,end:2}
 ],words);
 assert.equal(out[0].lemma,undefined);
 assert.equal(out[0].gloss,"");
 assert.equal(out[1].lemma,undefined);
});

test("compound nouns followed by a particle look up the longest Garu-supported noun",()=>{
 const parts=[{text:"손끝으로",type:"native",gloss:""}];
 const tokens=[{text:"손",pos:"NNG",start:0,end:1},{text:"끝",pos:"NNG",start:1,end:2},{text:"으로",pos:"JKB",start:2,end:4}];
 const result=applyGaruLemmaGlosses(parts,tokens,{손끝:"指尖"});
 assert.equal(result[0].text,"손끝으로");
 assert.equal(result[0].lemma,"손끝");
 assert.equal(result[0].gloss,"指尖");
});

test("lexical predicate with auxiliary keeps its lexical lemma",()=>{
 const morphs=[{text:"달리",pos:"VV"},{text:"어",pos:"EC"},{text:"주",pos:"VX"},{text:"ㄹ래",pos:"EF"}];
 assert.equal(lemmaFromMorphs("달려줄래",morphs,{}).lemma,"달리다");
 assert.equal(lemmaFromMorphs("달려가",[{text:"달리",pos:"VV"},{text:"가",pos:"VV"}],{}),null);
});

test("pronouns, counters and adverbs expose attested dictionary headwords",()=>{
 for(const [surface,root,pos,ending] of [["나를","나","NP","를"],["둘이","둘","NR","이"],["곳에","곳","NNB","에"],["문득","문득","MAG",""]]){
  const tokens=[{text:root,pos,start:0,end:root.length},...(ending?[{text:ending,pos:"JKB",start:root.length,end:surface.length}]:[])];
  const [out]=applyGaruLemmaGlosses([{text:surface,type:"native",gloss:""}],tokens,{});
  assert.equal(out.lemma,root);
  assert.equal(out.text,surface);
 }
});
test("ambiguous Hanja surfaces expose a lemma without assigning a spelling",()=>{
 const [out]=applyGaruLemmaGlosses([{text:"기사",type:"ambiguous",choices:["記事","技師"],gloss:""}],[{text:"기사",pos:"NNG",start:0,end:2}],{기사:"報導"});
 assert.equal(out.lemma,"기사");assert.equal(out.type,"ambiguous");assert.equal(out.gloss,"");
});

test("adverbial derivation requires the complete analyzer-backed surface",()=>{
 const tokens=[{text:"아슬아슬",pos:"MAG"},{text:"하",pos:"XSA"},{text:"게",pos:"EC"}];
 assert.equal(lemmaFromMorphs("아슬아슬하게",tokens,{}).lemma,"아슬아슬");
 assert.equal(lemmaFromMorphs("아슬아슬하다",tokens,{}),null);
 assert.equal(lemmaFromMorphs("아슬아슬하게",[tokens[0],{text:"하",pos:"XSV"},tokens[2]],{}),null);
});
test("derived predicates use the resulting part of speech when consulting a second dictionary",()=>{
 for(const [stem,tag,expected] of [["공부","XSV","VV"],["행복","XSA","VA"]]){
  const [word]=applyGaruLemmaGlosses([{text:stem+"하다",type:"native"}],
   [{text:stem,pos:"NNG",start:0,end:2},{text:"하",pos:tag,start:2,end:3},{text:"다",pos:"EF",start:3,end:4}],{});
  assert.equal(word.lexicalPos,expected);
 }
});

test('a recorded nominal prefix can recover a compound without swallowing a particle',()=>{
 const morphs=[{text:'맨',pos:'XPN'},{text:'발',pos:'NNG'},{text:'을',pos:'JKO'}];
 assert.equal(lemmaFromMorphs('맨발을',morphs,{}).lemma,'맨발');
 assert.equal(lemmaFromMorphs('발을',morphs,{}),null);
});
