import test from "node:test";
import assert from "node:assert/strict";
import {translateLyricsWithGemini} from "../src/gemini-translation.js";
import {translateLines} from "../src/line-translation.js";

test("Gemini translates whole song in one contextual request using header API key",async()=>{
 let requestedUrl="",requestedHeaders=null,requestedBody=null;
 const fetcher=async(url,init)=>{
  requestedUrl=url;
  requestedHeaders=init.headers;
  requestedBody=JSON.parse(init.body);
  return {
   ok:true,
   json:async()=>({
    candidates:[{
     content:{
      parts:[{text:'```json\n{"translations":{"0":"也許像南北極一樣","2":"相反的兩極為什麼會彼此吸引呢？"}}\n```'}]
     }
    }]
   })
  };
 };
 const lines=["어쩌면 N극 S극같이","Yeah, yeah","반대가 끌리는 이유란 게 뭔지?","어쩌면 N극 S극같이"];
 const cache={};
 const result=await translateLines(lines,{
  cache,fetcher,
  gemini:{apiKey:"test-secret-key",model:"gemini-2.5-flash",title:"WOW",artist:"IVE"}
 });
 assert.equal(requestedUrl.includes("test-secret-key"),false);
 assert.equal(requestedHeaders["x-goog-api-key"],"test-secret-key");
 assert.ok(requestedBody.contents[0].parts[0].text.includes("Yeah, yeah"));
 assert.equal(result.geminiError,"");
 assert.equal(result.rows[0].text,"也許像南北極一樣");
 assert.equal(result.rows[0].source,"Gemini");
 assert.equal(result.rows[1],null);
 assert.equal(result.rows[2].text,"相反的兩極為什麼會彼此吸引呢？");
 assert.equal(result.rows[3].text,"也許像南北極一樣");
 // Second run hits isolated Gemini cache with zero network requests.
 const second=await translateLines(lines,{
  cache,
  fetcher:async()=>{throw Error("cache should satisfy repeated song");},
  gemini:{apiKey:"test-secret-key",model:"gemini-2.5-flash"}
 });
 assert.equal(second.rows[0].text,"也許像南北極一樣");
 assert.equal(second.rows[0].source,"Gemini");
});

test("Gemini failure reports error and cleanly falls back to browser or MyMemory",async()=>{
 let myMemoryCalled=false;
 const fetcher=async(url)=>{
  if(url.includes("generativelanguage.googleapis.com")){
   return {ok:false,status:403,json:async()=>({})};
  }
  myMemoryCalled=true;
  return {ok:true,json:async()=>({responseStatus:200,responseData:{translatedText:"你好"}})};
 };
 const result=await translateLines(["안녕"],{
  fetcher,
  gemini:{apiKey:"bad-key",model:"gemini-2.5-flash"}
 });
 assert.match(result.geminiError,/403/);
 assert.equal(myMemoryCalled,true);
 assert.equal(result.rows[0].text,"你好");
 assert.equal(result.rows[0].source,"MyMemory");
});

test("user-provided Chinese still overrides Gemini translation",async()=>{
 let called=false;
 const result=await translateLines(["안녕"],{
  provided:"人工譯文",
  fetcher:async()=>{called=true;throw Error("should not call Gemini");},
  gemini:{apiKey:"test-key"}
 });
 assert.equal(called,false);
 assert.equal(result.rows[0].text,"人工譯文");
 assert.equal(result.rows[0].source,"provided");
});

test("translateLyricsWithGemini ignores empty key safely",async()=>{
 const res=await translateLyricsWithGemini(["안녕"],{apiKey:"  ",neededIndices:[0]});
 assert.equal(res.translations.size,0);
 assert.equal(res.error,"");
});
