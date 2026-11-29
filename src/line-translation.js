// Sentence-level translations use the existing MyMemory service.
// Verified official lyric translations are not available via a public API:
// user-supplied licensed translations take priority.
import {translateOne} from "./translation.js";
import {usableTranslation} from "./browser-translation.js";
export const LINE_CACHE_KEY="korean-lyrics-line-translation-v3";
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
export async function translateLines(koreanLines,{provided="",cache={},fetcher=fetch,signal,onProgress=()=>{},limit=70,browserTranslator=null}={}){
 const out=alignProvidedTranslations(koreanLines,provided);
 let translated=0,failed=0,attempted=0,consecutiveFailures=0,stopped=false;
 // Pre-fill cached translations first so we never re-translate already cached lines.
 koreanLines.forEach((rawText,i)=>{
  const text=rawText.trim();
  if(!text||out[i]||!HANGUL.test(text))return;
  const browserKey=cacheKey("Browser",text);
  const memoryKey=cacheKey("MyMemory",text);
  const browserCache=hasOwn(cache,browserKey)?cache[browserKey]:undefined;
  const memoryCache=hasOwn(cache,memoryKey)?cache[memoryKey]:undefined;
  if(browserTranslator&&typeof browserCache==="string"&&usableTranslation(browserCache,text)){
   out[i]={text:browserCache,source:"Browser"};return;
  }
  if(!browserTranslator&&typeof memoryCache==="string"&&usableTranslation(memoryCache,text)){
   out[i]={text:memoryCache,source:"MyMemory"};
  }
 });
 // Stage 1A: whole-song stanza-context pass for Chrome's built-in translator.
 // Only runs on multi-line stanzas (>=2 distinct lines) that still need Korean translation.
 if(browserTranslator&&!signal?.aborted){
  const stanzas=groupStanzas(koreanLines);
  const contextualStanzas=stanzas.filter(stanza=>{
   const distinct=new Set(stanza.lines);
   if(distinct.size<2)return false;
   return stanza.indices.some((idx,k)=>!out[idx]&&HANGUL.test(stanza.lines[k]));
  });
  let stanzaAttempted=0;
  const seenBlocks=new Map();
  for(const stanza of contextualStanzas){
   if(signal?.aborted)break;
   const block=stanza.lines.join("\n");
   let translatedBlock=seenBlocks.get(block);
   if(translatedBlock===undefined){
    stanzaAttempted++;
    try{
     const raw=await browserTranslator.translate(block,{signal});
     translatedBlock=typeof raw==="string"?raw.replace(/\r\n?/g,"\n").trim():"";
    }catch{translatedBlock="";}
    if(signal?.aborted)break;
    seenBlocks.set(block,translatedBlock);
    onProgress({attempted:stanzaAttempted,total:contextualStanzas.length,translated,failed});
   }
   if(!translatedBlock)continue;
   const parts=translatedBlock.split("\n");
   // Only adopt stanza translations when exact line boundaries are preserved.
   if(parts.length!==stanza.lines.length)continue;
   for(let k=0;k<stanza.indices.length;k++){
    const idx=stanza.indices[k],src=stanza.lines[k];
    if(out[idx]||!HANGUL.test(src))continue;
    const clean=usableTranslation(parts[k],src);
    if(!clean)continue;
    out[idx]={text:clean,source:"Browser"};
    cache[cacheKey("Browser",src)]=clean;
    translated++;
   }
  }
  // Propagate newly cached stanza translations to identical lines later in the song.
  koreanLines.forEach((rawText,i)=>{
   const text=rawText.trim();
   if(!text||out[i]||!HANGUL.test(text))return;
   const browserKey=cacheKey("Browser",text);
   const cached=hasOwn(cache,browserKey)?cache[browserKey]:undefined;
   if(typeof cached==="string"&&usableTranslation(cached,text)){
    out[i]={text:cached,source:"Browser"};
   }
  });
 }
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
