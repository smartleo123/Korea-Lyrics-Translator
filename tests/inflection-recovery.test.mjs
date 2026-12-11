import test from "node:test";
import assert from "node:assert/strict";
import {hasObjectBefore,recoverAttestedInflections,hasChineseEvidence} from "../src/inflection-recovery.js";
const dictionaryCore={"밀다":[{"p":"동사","fm":["밀어","미니"]}],"밀어":[{"p":"명사","s":[]}],"놀다":[{"p":"동사","fm":["놀아"]}]};
const dictionaryTranslation={"밀다":[[["推","朝另一個方向施力"]]],"놀다":[[["玩","參加娛樂活動"]]]};
const fetcher=async url=>({ok:true,json:async()=>url.includes("/core/")?dictionaryCore:dictionaryTranslation});
test("object particles provide syntax evidence for competing Hanja noun and verb forms",()=>{
 assert.equal(hasObjectBefore([{text:"널 "},{text:"밀어"}],1),true);
 assert.equal(hasObjectBefore([{text:"얼굴은 "},{text:"밀어"}],1),false);
});
test("attested inflection can replace a false Hanja homograph only when semantic evidence exists",async()=>{
 const lines=[[{text:"널 ",type:"native",gloss:"你"},{text:"밀어",type:"hanja",gloss:"蜜語",source:"dictionary"}]];
 const r=await recoverAttestedInflections(lines,[{text:"把你推進房間"}],{fetcher,converter:x=>x,coreBase:"https://sample.test/core/",translationBase:"https://sample.test/zh/"});
 assert.equal(r.corrected,1);
 assert.equal(lines[0][1].type,"native");
 assert.equal(lines[0][1].gloss,"推");
 assert.equal(lines[0][1].lemma,"밀다");
});
test("correct Hanja stays unchanged without matching verb evidence",async()=>{
 const lines=[[{text:"널 "},{text:"밀어",type:"hanja",gloss:"蜜語",source:"dictionary"}]];
 await recoverAttestedInflections(lines,[{text:"溫柔的蜜語"}],{fetcher,converter:x=>x,coreBase:"https://sample2.test/core/",translationBase:"https://sample2.test/zh/"});
 assert.equal(lines[0][1].gloss,"蜜語");
 assert.equal(lines[0][1].type,"hanja");
});
test("unlisted morphological forms remain untouched; no hardcoded suffix guesses",async()=>{
 const lines=[[{text:"부드러웠는데",type:"native",gloss:""}]];
 const r=await recoverAttestedInflections(lines,[{text:"雖然很柔軟"}],{fetcher,converter:x=>x,coreBase:"https://sample3.test/core/",translationBase:"https://sample3.test/zh/"});
 assert.equal(r.matched,0);
 assert.equal(lines[0][0].gloss,"");
});

test("a shared Han character or punctuation-separated fragments are not full semantic evidence",()=>{
 assert.equal(hasChineseEvidence("關心","心情不好"),false);
 assert.equal(hasChineseEvidence("關心","關，心"),false);
 assert.equal(hasChineseEvidence("關心","我很關心你"),true);
 assert.equal(hasChineseEvidence("推","把你推進房間"),true);
});
test("a weak shared Chinese character cannot overturn a Hanja annotation",async()=>{
 const lines=[[{text:"널 "},{text:"밀어",type:"hanja",gloss:"蜜語",source:"dictionary"}]];
 const f=async url=>({ok:true,json:async()=>url.includes("/core/")?dictionaryCore:{"밀다":[[["推開","推動"]]]}});
 await recoverAttestedInflections(lines,[{text:"打開房門"}],{fetcher:f,converter:x=>x,coreBase:"https://partial-match.test/core/",translationBase:"https://partial-match.test/zh/"});
 assert.equal(lines[0][1].type,"hanja");
});
test("multiple attested lemmas with an unresolved translation are not reduced to a single candidate",async()=>{
 const core={"밀다":[{p:"동사",fm:["밀어"]}],"밀어다":[{p:"동사",fm:["밀어"]}]};
 const lines=[[{text:"밀어",type:"native",gloss:""}]];
 const f=async url=>({ok:true,json:async()=>url.includes("/core/")?core:{"밀다":[[["推","施力"]]]}});
 const out=await recoverAttestedInflections(lines,[{text:"推開"}],{fetcher:f,converter:x=>x,coreBase:"https://incomplete-lemmas.test/core/",translationBase:"https://incomplete-lemmas.test/zh/"});
 assert.equal(out.matched,0);assert.equal(lines[0][0].gloss,"");
});
test("simplified subtitle is normalized before checking inflection evidence",async()=>{
 const lines=[[{text:"널 "},{text:"밀어",type:"hanja",gloss:"蜜語",source:"dictionary"}]];
 const f=async url=>({ok:true,json:async()=>url.includes("/core/")?dictionaryCore:{"밀다":[[["推開","推動"]]]}});
 await recoverAttestedInflections(lines,[{text:"推开你"}],{fetcher:f,converter:x=>x.replaceAll("开","開"),coreBase:"https://normalized-inflection.test/core/",translationBase:"https://normalized-inflection.test/zh/"});
 assert.equal(lines[0][1].gloss,"推開");assert.equal(lines[0][1].type,"native");
});

test('reverse index finds attested forms with a different initial syllable',async()=>{
 const calls=[];
 const fetcher=async url=>{
  calls.push(url);
  return {ok:true,json:async()=>url.includes('/forms/')?{'도와':['돕다']}:{'돕다':[[['幫助','提供協助']]]}};
 };
 const lines=[[{text:'도와',type:'unknown',gloss:''}]];
 const result=await recoverAttestedInflections(lines,[{text:'請幫助我'}],{
  fetcher,converter:x=>x,formBase:'test/forms/',translationBase:'test/translated/'});
 assert.equal(result.matched,1);
 assert.deepEqual(lines[0][0].lemmaCandidates,['돕다']);
 assert.equal(lines[0][0].lemma,'돕다');
 assert.deepEqual(calls,['test/forms/b3c4.json','test/translated/b3d5.json']);
});
