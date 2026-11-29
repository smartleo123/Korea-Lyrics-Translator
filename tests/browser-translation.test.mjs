import test from "node:test";
import assert from "node:assert/strict";
import {prepareBrowserTranslator,usableTranslation,LANGUAGE_PAIR} from "../src/browser-translation.js";
test("checks exact supported Korean / traditional Chinese language pair",async()=>{
 let options;
 const api={availability:async opts=>{options=opts;return "available";},create:async()=>({translate:async()=> "你好"})};
 const translator=await prepareBrowserTranslator({api});
 assert.deepEqual(options,LANGUAGE_PAIR);
 assert.equal(await translator.translate(),"你好");
});
test("unsupported and downloadable models are not automatically downloaded",async()=>{
 let created=false;
 const api={availability:async()=> "downloadable",create:async()=>{created=true;return {translate:async()=>""}}};
 assert.equal(await prepareBrowserTranslator({api}),null);
 assert.equal(created,false);
 await prepareBrowserTranslator({api,allowDownload:true,userGesture:true});
 assert.equal(created,true);
});
test("translator sanity checks reject untranslated and fake century conversions",()=>{
 assert.equal(usableTranslation("19 世紀的過時風格","我們的 19's kitsch"),"");
 assert.equal(usableTranslation("19's kitsch","19's kitsch"),"");
 assert.equal(usableTranslation("無對應","안녕"),"無對應");
 assert.equal(usableTranslation("你好","안녕"),"你好");
});

test("direct Annotate click invokes create before asynchronous availability",async()=>{
 let available=false,created=false;
 const api={availability:async()=>{available=true;return "downloadable";},
  create:()=>{created=true;return Promise.resolve({translate:async()=> "你好"});}};
 const task=prepareBrowserTranslator({api,allowDownload:true,userGesture:true});
 assert.equal(created,true);
 assert.equal(available,false);
 assert.ok(await task);
});
test("non-gesture initialization does not initiate language package download",async()=>{
 let calls=0;
 const api={availability:async()=> "downloadable",create:async()=>{calls++;return {translate:async()=> "你好"}}};
 assert.equal(await prepareBrowserTranslator({api}),null);
 assert.equal(calls,0);
});
test("allowDownload false checks availability even when userGesture is true",async()=>{
 let calls=0;
 const api={availability:async()=> "downloadable",create:async()=>{calls++;return {translate:async()=> "你好"}}};
 assert.equal(await prepareBrowserTranslator({api,allowDownload:false,userGesture:true}),null);
 assert.equal(calls,0);
});
test("stalled browser translator creation times out and aborts instead of freezing",async()=>{
 let aborted=false;
 const api={
  availability:async()=>"available",
  create:({signal})=>new Promise(()=>{
   signal?.addEventListener("abort",()=>{aborted=true;},{once:true});
  })
 };
 const result=await prepareBrowserTranslator({api,allowDownload:true,userGesture:true,timeoutMs:25});
 assert.equal(result,null);
 assert.equal(aborted,true);
});
test("active download progress extends timeout so real language pack downloads finish",async()=>{
 const percentages=[];
 const api={
  availability:async()=>"downloadable",
  create:({monitor})=>new Promise(resolve=>{
   const listeners=[];
   monitor?.({addEventListener:(name,fn)=>{if(name==="downloadprogress")listeners.push(fn);}});
   setTimeout(()=>listeners.forEach(fn=>fn({loaded:0.5})),15);
   setTimeout(()=>resolve({translate:async()=>"你好"}),55);
  })
 };
 const result=await prepareBrowserTranslator({
  api,allowDownload:true,userGesture:true,timeoutMs:35,progressTimeoutMs:150,
  onDownload:p=>percentages.push(p)
 });
 assert.ok(result);
 assert.deepEqual(percentages,[50]);
});
test("usableTranslation rejects leaked pivot-English tokens absent from source",()=>{
 assert.equal(usableTranslation("也許它就像一個 n 極 s-pole","어쩌면 N극 S극같이"),"");
 assert.equal(usableTranslation("也許像南北極一樣","어쩌면 N극 S극같이"),"也許像南北極一樣");
 assert.equal(usableTranslation("我喜歡 K-pop","난 K-pop 좋아해"),"我喜歡 K-pop");
});
