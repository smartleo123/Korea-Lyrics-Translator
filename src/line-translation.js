// Sentence-level translations use the existing MyMemory service.
// Verified official lyric translations are not available via a public API:
// user-supplied licensed translations take priority.
import {translateOne} from "./translation.js";
import {usableTranslation} from "./browser-translation.js";
export const LINE_CACHE_KEY="korean-lyrics-line-translation-v3";
const cacheKey=(provider,source)=>provider+"\u241E"+source;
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
const hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
export async function translateLines(koreanLines,{provided="",cache={},fetcher=fetch,signal,onProgress=()=>{},limit=70,browserTranslator=null}={}){
 const out=alignProvidedTranslations(koreanLines,provided);
 let translated=0,failed=0,attempted=0,consecutiveFailures=0,stopped=false;
 const unique=new Map();
 koreanLines.forEach((rawText,i)=>{
  const text=rawText.trim();
  if(!text||out[i]||!/[가-힣]/u.test(text))return;
  const browserKey=cacheKey("Browser",text);
  const memoryKey=cacheKey("MyMemory",text);
  const browserCache=hasOwn(cache,browserKey)?cache[browserKey]:undefined;
  const memoryCache=hasOwn(cache,memoryKey)?cache[memoryKey]:undefined;
  if(browserTranslator&&typeof browserCache==="string"&&usableTranslation(browserCache,text)){
   out[i]={text:browserCache,source:"Browser"};return;
  }
  if(!browserTranslator&&typeof memoryCache==="string"&&usableTranslation(memoryCache,text)){
   out[i]={text:memoryCache,source:"MyMemory"};return;
  }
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
     result=usableTranslation(await browserTranslator.translate(text,{signal}),text);
     if(result)provider="Browser";
    }catch{result="";}
    if(signal?.aborted)break;
   }
   if(!result){
    const memoryKey=cacheKey("MyMemory",text);
    const cachedMemory=hasOwn(cache,memoryKey)?cache[memoryKey]:undefined;
    result=usableTranslation(cachedMemory,text)||
      usableTranslation(await translateOne(text,{fetcher,signal,maxChars:500}),text);
   }
   if(result){
    for(const i of indices)out[i]={text:result,source:provider};
    cache[cacheKey(provider,text)]=result;translated++;consecutiveFailures=0;
   }else {failed++;consecutiveFailures++;}
  }catch(err){if(signal?.aborted)break;failed++;consecutiveFailures++;}
  onProgress({attempted,total:pending.length,translated,failed});
  if(consecutiveFailures>=3){stopped=true;break;}
 }
 return {rows:out,translated,failed,skipped:Math.max(0,unique.size-attempted),attempted,stopped};
}
export function outputLinesWithTranslation(koreanLines,translations){
 return koreanLines.map((k,i)=>({source:k,translation:translations?.[i]?.text||"",translationSource:translations?.[i]?.source||""}));
}
