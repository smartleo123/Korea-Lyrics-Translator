// Optional whole-song contextual Korean -> Taiwan Traditional Chinese lyric translation
// via Google Gemini API (using the user's own free-tier API key stored locally).
// When no API key is configured, the app stays 100% key-free (Browser Translator / MyMemory).
import {usableTranslation} from "./browser-translation.js";

export const GEMINI_KEY_STORAGE="korean-lyrics-gemini-key-v1";
export const GEMINI_MODEL_STORAGE="korean-lyrics-gemini-model-v1";
export const DEFAULT_GEMINI_MODEL="gemini-2.5-flash";
export const GEMINI_MODELS=Object.freeze(["gemini-2.5-flash","gemini-2.5-flash-lite"]);
const API_BASE="https://generativelanguage.googleapis.com/v1beta/models/";

function buildPrompt(koreanLines,neededIndices,{title="",artist=""}={}){
 const header=[
  title?"歌曲名稱："+title:"",
  artist?"歌手："+artist:""
 ].filter(Boolean).join(" / ");
 const fullLyrics=koreanLines
  .map((line,i)=>line.trim()?`${i}: ${line}`:"")
  .filter(Boolean)
  .join("\n");
 return [
  "你是專業的韓語歌詞繁體中文（臺灣用語）翻譯員。",
  "請根據整首歌詞的上下文與語氣，將指定編號的韓文歌詞行翻譯成自然、道地、貼近原意的臺灣繁體中文。",
  "規則：",
  "1. 必須以整首歌上下文理解比喻與口語（例如磁鐵 N극/S극 可依語境譯為南北極，반대 在異極相吸語境譯為相反而非反對派）。",
  "2. 每一行獨立對應原本行號，不可合併或拆行，不可加註解、羅馬拼音或括號說明。",
  "3. 僅回傳 JSON 物件，格式為 {\"translations\":{\"行號\":\"繁體中文譯文\"}}，不要輸出其他文字。",
  header?`\n歌曲資訊：${header}`:"",
  `\n完整歌詞（供上下文參考）：\n${fullLyrics}`,
  `\n請翻譯以下行號：${neededIndices.join(", ")}`
 ].filter(Boolean).join("\n");
}

function parseTranslationsJson(rawText){
 const text=String(rawText||"").trim()
  .replace(/^```(?:json)?\s*/i,"")
  .replace(/\s*```$/,"")
  .trim();
 if(!text)return null;
 try{
  const parsed=JSON.parse(text);
  if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed)){
   if(parsed.translations&&typeof parsed.translations==="object"&&!Array.isArray(parsed.translations)){
    return parsed.translations;
   }
   return parsed;
  }
 }catch{}
 return null;
}

export async function translateLyricsWithGemini(koreanLines,{
 apiKey="",model=DEFAULT_GEMINI_MODEL,title="",artist="",neededIndices=[],
 fetcher=fetch,signal,timeoutMs=25000
}={}){
 const key=String(apiKey||"").trim();
 if(!key||!neededIndices.length)return {translations:new Map(),error:""};
 if(signal?.aborted)return {translations:new Map(),error:"",aborted:true};
 const safeModel=GEMINI_MODELS.includes(model)?model:DEFAULT_GEMINI_MODEL;
 const url=`${API_BASE}${encodeURIComponent(safeModel)}:generateContent`;
 const controller=new AbortController();
 const onAbort=()=>controller.abort();
 signal?.addEventListener("abort",onAbort,{once:true});
 const timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const response=await fetcher(url,{
   method:"POST",
   signal:controller.signal,
   headers:{
    "Content-Type":"application/json",
    "x-goog-api-key":key
   },
   body:JSON.stringify({
    contents:[{role:"user",parts:[{text:buildPrompt(koreanLines,neededIndices,{title,artist})}]}],
    generationConfig:{
     temperature:0.2,
     responseMimeType:"application/json"
    }
   })
  });
  if(!response.ok){
   if(response.status===400||response.status===401||response.status===403){
    return {translations:new Map(),error:"Gemini API Key 無效或無權限（HTTP "+response.status+"）"};
   }
   if(response.status===429){
    return {translations:new Map(),error:"Gemini API 請求過於頻繁或超出免費額度（HTTP 429）"};
   }
   return {translations:new Map(),error:"Gemini 翻譯服務暫時無法使用（HTTP "+response.status+"）"};
  }
  const data=await response.json();
  const rawText=data?.candidates?.[0]?.content?.parts?.map(p=>typeof p?.text==="string"?p.text:"").join("")||"";
  const mapped=parseTranslationsJson(rawText);
  const translations=new Map();
  if(mapped){
   for(const idx of neededIndices){
    const candidate=mapped[String(idx)];
    const clean=usableTranslation(candidate,koreanLines[idx]?.trim()||"");
    if(clean)translations.set(idx,clean);
   }
  }
  return {translations,error:translations.size?"":"Gemini 回傳格式無法解析"};
 }catch(err){
  if(signal?.aborted)return {translations:new Map(),error:"",aborted:true};
  if(controller.signal.aborted)return {translations:new Map(),error:"Gemini 翻譯逾時"};
  return {translations:new Map(),error:"Gemini 連線失敗"};
 }finally{
  clearTimeout(timer);
  signal?.removeEventListener("abort",onAbort);
 }
}
