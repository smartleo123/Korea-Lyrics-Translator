import test from 'node:test';
import assert from 'node:assert/strict';
import {alignProvidedTranslations,groupStanzas,translateLines,outputLinesWithTranslation} from '../src/line-translation.js';
test('provided translation takes priority and keeps original blank lines',async()=>{
 const ko=['안녕','','고마워'];
 const arr=alignProvidedTranslations(ko,'你好\n\n謝謝');
 assert.deepEqual(arr.map(x=>x?.text||''),['你好','','謝謝']);
 const fetcher=async()=>{throw Error('should not request MyMemory');};
 const result=await translateLines(ko,{provided:'你好\n\n謝謝',fetcher});
 assert.equal(result.translated,0);assert.deepEqual(outputLinesWithTranslation(ko,result.rows).map(x=>x.translation),['你好','','謝謝']);
});
test('missing line falls back to MyMemory; repeat lines are deduplicated',async()=>{
 const ko=['안녕','','안녕'];
 let requests=0;
 const fetcher=async()=>{requests++;return {ok:true,json:async()=>({responseStatus:200,responseData:{translatedText:'你好'}})};};
 const result=await translateLines(ko,{fetcher});
 assert.equal(result.translated,1);assert.equal(requests,1);
 assert.equal(result.rows[0].text,'你好');assert.equal(result.rows[2].text,'你好');
 assert.equal(result.rows[1],null);
});

test('browser translator takes precedence over old MyMemory cache, with isolated provider cache',async()=>{
 const cache={"안녕":"舊版錯誤翻譯","MyMemory\u241E안녕":"你好","Browser\u241E안녕":"您好"};
 const translator={translate:async()=>{throw Error("Browser cache should win");}};
 const result=await translateLines(["안녕"],{cache,browserTranslator:translator,fetcher:async()=>{throw Error("should not fetch")}});
 assert.equal(result.rows[0].text,"您好");
 assert.equal(result.rows[0].source,"Browser");
});
test('browser model output is preferred, and identical refrain is translated once',async()=>{
 let browserCalls=0,networkCalls=0;
 const translator={translate:async()=>{browserCalls++;return "我喜歡自由";}};
 const fetcher=async()=>{networkCalls++;throw Error("not expected");};
 const result=await translateLines(["자유를 좋아해","자유를 좋아해"],{browserTranslator:translator,fetcher});
 assert.equal(result.rows[1].source,"Browser");
 assert.equal(browserCalls,1);
 assert.equal(networkCalls,0);
});
test('unsupported, failed or untranslated browser output gracefully falls back to MyMemory',async()=>{
 const translator={translate:async()=> "안녕"};
 const fetcher=async()=>({ok:true,json:async()=>({responseStatus:200,responseData:{translatedText:"你好"}})});
 const result=await translateLines(["안녕"],{browserTranslator:translator,fetcher});
 assert.equal(result.rows[0].text,"你好");
 assert.equal(result.rows[0].source,"MyMemory");
});
test('provided line remains highest priority even if browser is enabled',async()=>{
 const translator={translate:async()=>{throw Error("should not run")}};
 const out=await translateLines(["안녕"],{provided:"人工你好",browserTranslator:translator});
 assert.equal(out.rows[0].source,"provided");
});
test('non-Korean intro lines do not trigger failure abort or waste quota for Korean lines',async()=>{
 const requested=[];
 const fetcher=async(url)=>{
  const q=new URL(url).searchParams.get('q');
  requested.push(q);
  return {ok:true,json:async()=>({responseStatus:200,responseData:{translatedText:'愛你'}})};
 };
 const ko=['Yeah, yeah','Ooh, ooh, ooh','Baby got me looking crazy','사랑해','사랑해 '];
 const result=await translateLines(ko,{fetcher});
 assert.deepEqual(requested,['사랑해']);
 assert.equal(result.stopped,false);
 assert.equal(result.failed,0);
 assert.equal(result.rows[0],null);
 assert.equal(result.rows[3].text,'愛你');
 assert.equal(result.rows[4].text,'愛你');
});
test('aborted browser translation does not fall back to MyMemory cache or network',async()=>{
 const controller=new AbortController();
 let fetched=false;
 const translator={translate:async()=>{controller.abort();throw Error('aborted');}};
 const result=await translateLines(['안녕'],{
  browserTranslator:translator,
  cache:{'MyMemory\u241E안녕':'快取你好'},
  signal:controller.signal,
  fetcher:async()=>{fetched=true;return {ok:true,json:async()=>({responseStatus:200,responseData:{translatedText:'你好'}})};}
 });
 assert.equal(fetched,false);
 assert.equal(result.rows[0],null);
});
test('independent lyric lines never accept shifted stanza output, even with equal line count',async()=>{
 const calls=[];
 const translator={translate:async text=>{calls.push(text);if(text.includes('\n'))return '第二行\n第一行';return text==='첫 줄'?'第一行':'第二行';}};
 const result=await translateLines(['첫 줄','두 번째 줄','','첫 줄'],{browserTranslator:translator,fetcher:async()=>{throw Error('unexpected network')}});
 assert.deepEqual(calls,['첫 줄','두 번째 줄']);
 assert.deepEqual(result.rows.map(x=>x?.text||''),['第一行','第二行','','第一行']);
});
test('unusable browser translation falls back on the same line',async()=>{
 const result=await translateLines(['더 멀리'],{browserTranslator:{translate:async()=> '補充'},fetcher:async()=>({ok:true,json:async()=>({responseStatus:200,responseData:{translatedText:'更遠'}})})});
 assert.equal(result.rows[0].text,'更遠');
 assert.equal(result.rows[0].source,'MyMemory');
});

test('stalled browser translation falls back without blocking the lyric pipeline',async()=>{
 const r=await translateLines(['안녕'],{browserTimeoutMs:15,browserTranslator:{translate:()=>new Promise(()=>{})},fetcher:async()=>({ok:true,json:async()=>({responseStatus:200,responseData:{translatedText:'你好'}})})});
 assert.equal(r.rows[0].source,'MyMemory');
});

test('local mode continues using the browser through misses without remote requests',async()=>{
 let remote=0;
 const result=await translateLines(['일','이','삼','사'],{allowRemote:false,
  browserTranslator:{translate:async text=>text==='사'?'第四行':''},
  fetcher:async()=>{remote++;throw Error('unexpected');}});
 assert.equal(remote,0);
 assert.equal(result.rows[3].text,'第四行');
});
test('quota response stops remote calls while later browser translations remain eligible',async()=>{
 let remote=0;
 const r=await translateLines(['가','나','다'],{browserTranslator:{translate:async text=>text==='다'?'最後':''},
  fetcher:async()=>{remote++;return {ok:true,json:async()=>({responseStatus:429})};}});
 assert.equal(remote,1);
 assert.equal(r.quotaExceeded,true);
 assert.equal(r.rows[2].text,'最後');
});
