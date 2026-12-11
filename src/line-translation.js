// Sentence-level translations use the existing MyMemory service.
// Verified official lyric translations are not available via a public API:
// user-supplied licensed translations take priority.
import {translateOne,TranslationQuotaError} from "./translation.js";
import {usableTranslation} from "./browser-translation.js";
export const LINE_CACHE_KEY="korean-lyrics-line-translation-v4";
const cacheKey=(provider,source)=>provider+"\u241E"+source;
const HANGUL=/[가-힣]/u;
export function alignProvidedTranslations(koreanLines,provided){
 const input=String(provided||"");
 if(!input.trim())return koreanLines.map(()=>null);
 const translations=input.replace(/\r\n?/g,"\n").split("\n");
 const srcNonEmpty=koreanLines.map((s,i)=>s.trim()?i:-1).filter(i=>i>=0);
 const nonEmptyTranslation=translations.filter(s=>s.trim());
 const out=koreanLines.map(()=>null);
 // Perfect line-for-line match preserves section breaks.
 if(translations.length===koreanLines.length){
  translations.forEach((s,i)=>{if(koreanLines[i].trim()&&s.trim())out[i]={text:s.trim(),source:"provided"};});
  return out;
 }
 // If user omitted empty stanzas, align successive nonempty lines only.
 if(nonEmptyTranslation.length===srcNonEmpty.length){
  srcNonEmpty.forEach((sourceIndex,i)=>out[sourceIndex]={text:nonEmptyTranslation[i].trim(),source:"provided"});
 }
 return out;
}
// Scan the whole song first and group consecutive non-empty lines into stanzas
// so the browser translator receives multi-line context instead of fragments.
export function groupStanzas(koreanLines,{maxLines=6,maxChars=320}={}){
 const stanzas=[];
 let indices=[],lines=[],chars=0;
 const flush=()=>{
  if(indices.length){stanzas.push({indices,lines});indices=[];lines=[];chars=0;}
 };
 koreanLines.forEach((raw,i)=>{
  const text=String(raw||"").trim();
  if(!text){flush();return;}
  if(lines.length&&(lines.length>=maxLines||chars+text.length+1>maxChars))flush();
  indices.push(i);
  lines.push(text);
  chars+=text.length+1;
 });
 flush();
 return stanzas;
}
const hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
// A provider can stall after initialization. Bound each individual call.
export async function boundedBrowserTranslation(translator,text,signal,timeoutMs=12000){
 if(signal?.aborted)return "";
 const controller=new AbortController();
 let timer,abort;
 const stop=new Promise(resolve=>{
  abort=()=>{controller.abort();resolve("");};
  signal?.addEventListener("abort",abort,{once:true});
  timer=setTimeout(abort,timeoutMs);
 });
 try{return await Promise.race([Promise.resolve().then(()=>translator.translate(text,{signal:controller.signal})),stop]);}
 finally{clearTimeout(timer);signal?.removeEventListener("abort",abort);}
}
export async function translateLines(koreanLines,{provided="",cache={},fetcher=fetch,signal,onProgress=()=>{},limit=70,allowRemote=true,browserTranslator=null,browserTimeoutMs=12000}={}){
 const out=alignProvidedTranslations(koreanLines,provided);
 let quotaExceeded=false;
 let translated=0,failed=0,attempted=0,consecutiveFailures=0,stopped=false;
 // Pre-fill cached translations first so we never re-translate already cached lines.
 koreanLines.forEach((rawText,i)=>{
  const text=rawText.trim();
  if(!text||out[i]||!HANGUL.test(text))return;
  const browserKey=cacheKey("Browser",text);
  const memoryKey=cacheKey("MyMemory",text);
  const browserCache=hasOwn(cache,browserKey)?cache[browserKey]:undefined;
  const memoryCache=hasOwn(cache,memoryKey)?cache[memoryKey]:undefined;
  if((browserTranslator||!allowRemote)&&typeof browserCache==="string"&&usableTranslation(browserCache,text)){
   out[i]={text:browserCache,source:"Browser"};return;
  }
  if(!browserTranslator&&typeof memoryCache==="string"&&usableTranslation(memoryCache,text)){
   out[i]={text:memoryCache,source:"MyMemory"};
  }
 });
 // Translate each original lyric line independently. Equal stanza line counts do not prove semantic alignment.
 // Stage 1B: deduplicated line-by-line fallback for any remaining Korean lines.
 const unique=new Map();
 koreanLines.forEach((rawText,i)=>{
  const text=rawText.trim();
  if(!text||out[i]||!HANGUL.test(text))return;
  if(!unique.has(text))unique.set(text,[]);
  unique.get(text).push(i);
 });
 const pending=[...unique.entries()].slice(0,limit);
 for(const [text,indices] of pending){
  if(signal?.aborted)break;
  attempted++;
  try{
   let result="",provider="MyMemory";
   if(browserTranslator){
    try{
     result=usableTranslation(await boundedBrowserTranslation(browserTranslator,text,signal,browserTimeoutMs),text);
     if(result)provider="Browser";
    }catch{result="";}
    if(signal?.aborted)break;
   }
   if(!result){
    const memoryKey=cacheKey("MyMemory",text);
    const cachedMemory=hasOwn(cache,memoryKey)?cache[memoryKey]:undefined;
    result=usableTranslation(cachedMemory,text)||
      (allowRemote&&!quotaExceeded?usableTranslation(await translateOne(text,{fetcher,signal,maxChars:500}),text):"");
   }
   if(result){
    for(const i of indices)out[i]={text:result,source:provider};
    cache[cacheKey(provider,text)]=result;translated++;consecutiveFailures=0;
   }else {failed++;consecutiveFailures++;}
  }catch(err){if(signal?.aborted)break;failed++;consecutiveFailures++;if(err instanceof TranslationQuotaError)quotaExceeded=true;}
  onProgress({attempted,total:pending.length,translated,failed});
  if(!browserTranslator&&(quotaExceeded||consecutiveFailures>=3)){stopped=true;break;}
 }
 return {rows:out,quotaExceeded,translated,failed,skipped:Math.max(0,unique.size-attempted),attempted,stopped};
}
export function outputLinesWithTranslation(koreanLines,translations){
 return koreanLines.map((k,i)=>({source:k,translation:translations?.[i]?.text||"",translationSource:translations?.[i]?.source||""}));
}
