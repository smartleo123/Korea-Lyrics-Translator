import test from "node:test";
import assert from "node:assert/strict";
import {dictionaryGloss,dictionaryShard,fillDictionaryGlosses,keyForLemma,restoreDictionaryAnnotations,DICTIONARY_BASE,pinnedMirror,previousDictionaryGloss} from "../src/krdict.js";

test("real Korean learner dictionary shard schema yields a concise Chinese gloss",()=>{
 assert.equal(dictionaryGloss([[["讲，述说","用语言表达"]]],x=>x.replace("讲","講")),"講");
 assert.equal(dictionaryGloss([[["一种意思","第一义"],["另一种意思","第二义"]]]),"一种意思");
 assert.equal(dictionaryGloss([[["一种意思","第一义"],["另一种意思","第二义"]]],x=>x.replaceAll("种","種"),"這是另一種意思"),"另一種意思");
 assert.equal(dictionaryGloss([[["一","1"],["二","2"],["三","3"],["四","4"]]]),"一");
 assert.equal(dictionaryGloss(undefined),"");
 assert.equal(keyForLemma("말하다"),"b9d0");
 assert.equal(keyForLemma("?"),null);
});
test("missing word is filled with keyed Korean dictionary meaning without changing Hanja",async()=>{
 const lines=[[{text:"좋을",type:"native",gloss:"",lemma:"좋다"},{text:" ",type:"plain"},
  {text:"고백",type:"hanja",gloss:"告白"}]];
 const requested=[];
 const fetcher=async(url)=>{requested.push(url);return {ok:true,json:async()=>({"좋다":[[["好，良好","质量好"]]]})};};
 const result=await fillDictionaryGlosses(lines,{fetcher,converter:x=>x.replace("良好","良好"),baseUrl:"https://dictionary.example/"});
 assert.equal(result.matched,1);
 assert.equal(lines[0][0].gloss,"好");
 assert.equal(lines[0][0].translationSource,"KRDICT");
 assert.equal(lines[0][0].text,"좋을");
 assert.equal(lines[0][2].gloss,"告白");
 assert.ok(requested.some(url=>url.endsWith("/c88b.json")));
});
test("polysemous, corrupt, or unavailable dictionary data is not invented",async()=>{
 const lines=[[{text:"하나",type:"native",gloss:""},{text:"둘",type:"native",gloss:""}]];
 const fetcher=async(url)=>url.endsWith("d558.json")
  ?{ok:true,json:async()=>({"하나":[[["一","数字"],["单一","只有一个"]]]})}
  :{ok:false,status:404,json:async()=>({})};
 const r=await fillDictionaryGlosses(lines,{fetcher,converter:x=>x,baseUrl:"https://dictionary.test/"});
 assert.equal(r.matched,1);
 assert.ok(r.failed>=1);
 assert.equal(lines[0][0].gloss,"一");
 assert.equal(lines[0][1].gloss,"");
});
test("source and user-supplied glosses always outrank dictionary",async()=>{
 const lines=[[{text:"좋다",type:"native",gloss:"我設定的詞義",source:"custom"}]];
 let calls=0;
 const r=await fillDictionaryGlosses(lines,{fetcher:async()=>{calls++;throw Error("unexpected")},converter:x=>x});
 assert.equal(r.matched,0);
 assert.equal(calls,0);
});
test("aborted dictionary requests never mutate annotations",async()=>{
 const signal=new AbortController();signal.abort();
 const lines=[[{text:"좋다",type:"native",gloss:""}]];
 const result=await fillDictionaryGlosses(lines,{signal:signal.signal,converter:x=>x});
 assert.equal(result.aborted,true);
 assert.equal(lines[0][0].gloss,"");
});

test("long lyrics search all unique dictionary shards instead of silently truncating at 32",async()=>{
 const candidates=Array.from({length:38},(_,i)=>({
  text:String.fromCharCode(0xac00+i*28),type:"native",gloss:""
 }));
 let requestCount=0;
 const lines=[candidates];
 const fetcher=async()=>{requestCount++;return {ok:true,json:async()=>({})};};
 const result=await fillDictionaryGlosses(lines,{fetcher,converter:x=>x,baseUrl:"https://all-shards.test/"});
 assert.equal(result.skippedShards,0);
 assert.equal(requestCount,38);
 assert.equal(result.failed,0);
});
test("explicit shard budgets report omitted shards and preserve unknown words",async()=>{
 const lines=[[{text:"가가",type:"native",gloss:""},{text:"나나",type:"native",gloss:""}]];
 const result=await fillDictionaryGlosses(lines,{fetcher:async()=>({ok:true,json:async()=>({})}),converter:x=>x,baseUrl:"https://limited-shards.test/",maxShards:1});
 assert.equal(result.skippedShards,1);
 assert.ok(lines[0].every(w=>!w.gloss));
});

test("selects one plausible sense using line translation, not slash-separated synonyms",async()=>{
 const lines=[[{text:"얼음장",type:"native",gloss:""}]];
 const fetcher=async()=>({ok:true,json:async()=>({"얼음장":[[["冰層，冰塊，冰磚","用於形容非常寒冷的物體"]]]})});
 const out=await fillDictionaryGlosses(lines,{fetcher,baseUrl:"https://sense.test/",converter:x=>x,contexts:[{text:"像冰塊一樣冷酷"}]});
 assert.equal(out.matched,1);
 assert.equal(lines[0][0].gloss,"冰塊");
 assert.equal(lines[0][0].gloss.includes("／"),false);
});

test("dictionary definition disambiguates synonyms without a song-specific answer table",()=>{
 const senses=[[["清晰，清楚","明晰、明确。"],["聪慧","聪明伶俐。"]]];
 const convert=x=>x.replaceAll("聪","聰").replaceAll("丽","麗").replaceAll("晰","晰").replaceAll("确","確");
 assert.equal(dictionaryGloss(senses,convert,"因為我很聰明"),"聰慧");
 assert.equal(dictionaryGloss(senses,convert,"說明很清晰"),"清晰");
});
test("aborting an in-flight shard immediately evicts it so a retry succeeds",async()=>{
 const firstAbort=new AbortController();
 let calls=0;
 const fetcher=(url,{signal})=>{
  calls++;
  if(calls===1){
   return new Promise((_,reject)=>{
    signal.addEventListener("abort",()=>reject(new Error("aborted")),{once:true});
   });
  }
  return Promise.resolve({ok:true,json:async()=>({"가을":[[["秋天","季節"]]]})});
 };
 const first=dictionaryShard("ac00",{fetcher,signal:firstAbort.signal,baseUrl:"https://abort-race.test/"});
 firstAbort.abort();
 // Retry synchronously right after abort, before microtask rejection settles.
 const second=dictionaryShard("ac00",{fetcher,baseUrl:"https://abort-race.test/"});
 await assert.rejects(first,/aborted/);
 const data=await second;
 assert.ok(data["가을"]);
 assert.equal(calls,2);
});
test("stalled dictionary shard fetch respects timeoutMs",async()=>{
 const fetcher=(url,{signal})=>new Promise((_,reject)=>{
  signal.addEventListener("abort",()=>reject(new Error("timeout abort")),{once:true});
 });
 await assert.rejects(
  dictionaryShard("ac01",{fetcher,baseUrl:"https://timeout.test/",timeoutMs:25}),
  /timeout abort/
 );
});
test("restoreDictionaryAnnotations preserves KRDICT and inflection glosses while honoring custom edits",()=>{
 const previous=[[
  {text:"다람쥐",type:"native",gloss:"松鼠",lemma:"다람쥐",translationSource:"KRDICT"},
  {text:" ",type:"plain",gloss:""},
  {text:"밀어",type:"native",source:"attested-inflection",gloss:"推",lemma:"밀다",translationSource:"KRDICT-inflection"},
  {text:" ",type:"plain",gloss:""},
  {text:"사랑",type:"native",gloss:"愛",translationSource:"KRDICT"}
 ]];
 const next=[[
  {text:"다람쥐",type:"native",gloss:""},
  {text:" ",type:"plain",gloss:""},
  {text:"밀어",type:"hanja",gloss:"蜜語",source:"dictionary"},
  {text:" ",type:"plain",gloss:""},
  {text:"사랑",type:"native",gloss:"",source:"custom"}
 ]];
 restoreDictionaryAnnotations(next,previous,{사랑:{type:"native",gloss:"",source:"custom"}});
 assert.equal(next[0][0].gloss,"松鼠");
 assert.equal(next[0][0].translationSource,"KRDICT");
 assert.equal(next[0][2].type,"native");
 assert.equal(next[0][2].gloss,"推");
 assert.equal(next[0][2].translationSource,"KRDICT-inflection");
 assert.equal(next[0][4].gloss,"");
});
test("dictionaryGloss ignores unrelated song-wide cues",()=>{
 const senses=[[["清晰，清楚","明晰、明确。"],["聪慧","聪明伶俐。"]]];
 const convert=x=>x.replaceAll("聪","聰").replaceAll("确","確");
 assert.equal(dictionaryGloss(senses,convert,"無關句子","整首歌都在稱讚你很聰明"),"清晰");
 assert.equal(dictionaryGloss(senses,convert,"畫面很清晰","整首歌都在稱讚你很聰明"),"清晰");
});

test("generic lexical prior can be corrected by stronger attested context, not custom or grammar glosses",async()=>{
 const lines=[[{text:"눈",type:"native",gloss:"眼睛",translationSource:"lexicon"},{text:"눈",type:"native",gloss:"自訂",source:"custom"},{text:"눈",type:"native",gloss:"眼睛",source:"grammar-evidence"}]];
 const fetcher=async()=>({ok:true,json:async()=>({"눈":[[["雪","冰晶"]],[["眼睛","視覺器官"]]]})});
 await fillDictionaryGlosses(lines,{fetcher,converter:x=>x,baseUrl:"https://reselect.test/",contexts:[{text:"白雪落下"}]});
 assert.deepEqual(lines[0].map(p=>p.gloss),["雪","自訂","眼睛"]);
});
test("weak or missing context does not replace an existing gloss",async()=>{
 const lines=[[{text:"눈",type:"native",gloss:"眼睛",translationSource:"lexicon"}]];
 await fillDictionaryGlosses(lines,{fetcher:async()=>({ok:true,json:async()=>({"눈":[[["雪","冰晶"]]]})}),converter:x=>x,baseUrl:"https://retain.test/"});
 assert.equal(lines[0][0].gloss,"眼睛");
});

test("ambiguous Hanja receives a Chinese meaning but no inferred Hanja spelling",async()=>{
 const part={text:"기사",type:"ambiguous",choices:["記事","技師"],gloss:"",lemma:"기사"};
 await fillDictionaryGlosses([[part]],{fetcher:async()=>({ok:true,json:async()=>({"기사":[[["報導","新聞報導"]],[["司機","駕駛"]]]})}),baseUrl:"https://ambiguous-meaning.test/",converter:x=>x,contexts:[{text:"計程車司機"}]});
 assert.equal(part.gloss,"司機");assert.equal(part.type,"ambiguous");assert.deepEqual(part.choices,["記事","技師"]);
});
test("dictionary restoration does not leak old senses into a changed source line",()=>{
 const next=[[{text:"눈",type:"native",gloss:""},{text:"이 내린다",type:"plain"}]];
 const previous=[[{text:"눈",type:"native",gloss:"眼睛",translationSource:"KRDICT"},{text:"을 감는다",type:"plain"}]];
 restoreDictionaryAnnotations(next,previous);
 assert.equal(next[0][0].gloss,"");
});

test("official pinned dictionary mirror is attempted after provider failure",async()=>{
 const urls=[];
 const result=await dictionaryShard("ac99",{baseUrl:DICTIONARY_BASE,fetcher:async url=>{
  urls.push(url);
  return url.startsWith("https://cdn.jsdelivr.net/")?{ok:false,status:503}:{ok:true,json:async()=>({"가": [[["去","移動"]]]})};
 },retries:0});
 assert.equal(urls.length,2);
 assert.equal(urls[1],pinnedMirror(DICTIONARY_BASE)+"ac99.json");
 assert.ok(result["가"]);
 assert.equal(pinnedMirror("https://other.test/"),null);
});
test("dictionary choice avoids matches manufactured across clause boundaries",()=>{
 const tr=[[["照顧","照料"]],[["關心","關懷"]]];
 assert.equal(previousDictionaryGloss(tr,x=>x,"門關，心情不好"),"關心");
 assert.equal(dictionaryGloss(tr,x=>x,"門關，心情不好"),"照顧");
});
