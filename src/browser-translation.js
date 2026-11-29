// Chrome's built-in Translator API: no API key, no hosted model.
// A language pack may need a user-initiated download. All features are optional.
export const LANGUAGE_PAIR=Object.freeze({sourceLanguage:"ko",targetLanguage:"zh-Hant"});
let readyTranslator;
function raceTimeout(promise,ms,onTimeout){
 let timer;
 const timeout=new Promise(resolve=>{
  timer=setTimeout(()=>{onTimeout?.();resolve(undefined);},ms);
 });
 return Promise.race([promise,timeout]).finally(()=>clearTimeout(timer));
}
export async function prepareBrowserTranslator({
 api=globalThis.Translator,allowDownload=false,userGesture=false,onDownload=()=>{},
 timeoutMs=3000,progressTimeoutMs=15000
}={}){
 if(readyTranslator&&api===globalThis.Translator)return readyTranslator;
 if(!api||typeof api.availability!=="function"||typeof api.create!=="function")return null;
 // In a direct user click with download allowed, call create synchronously before the first await:
 // a downloadable Chrome language pack requires transient user activation.
 if(!allowDownload||!userGesture){
  let availability;
  try{availability=await raceTimeout(Promise.resolve(api.availability({...LANGUAGE_PAIR})),timeoutMs);}catch{return null;}
  if(availability!=="available")return null;
 }
 const controller=new AbortController();
 let timer=null,timedOut=false,lastLoaded=-1;
 let finishTimeout;
 const timeoutPromise=new Promise(resolve=>{finishTimeout=resolve;});
 const arm=ms=>{
  if(timer!==null)clearTimeout(timer);
  timer=setTimeout(()=>{timedOut=true;controller.abort();finishTimeout(null);},ms);
 };
 try{
  const creation=Promise.resolve(api.create({
   ...LANGUAGE_PAIR,
   signal:controller.signal,
   monitor(monitor){monitor?.addEventListener?.("downloadprogress",event=>{
    const loaded=Number(event.loaded)||0;
    onDownload(Math.round(loaded*100));
    // Active language-pack download progress extends the stall deadline.
    if(!timedOut&&loaded>0&&loaded>lastLoaded){lastLoaded=loaded;arm(progressTimeoutMs);}
   });}
  }));
  // Prevent unhandled rejection if create() rejects after timing out.
  creation.catch(()=>{});
  arm(timeoutMs);
  const translator=await Promise.race([creation,timeoutPromise]);
  if(timedOut||typeof translator?.translate!=="function")return null;
  if(api===globalThis.Translator)readyTranslator=translator;
  return translator;
 }catch{return null;}
 finally{if(timer!==null)clearTimeout(timer);}
}
export function usableTranslation(result,source){
 const value=typeof result==="string"?result.trim():"";
 if(!value||value===source)return "";
 if(/^(?:補充|补充|無對應詞彙|无对应词汇|無法翻譯|无法翻译|未找到翻譯)[。！!\s]*$/u.test(value))return "";
 if(/[가-힣]/u.test(value)&&/[가-힣]/u.test(source)&&!/[㐀-鿿]/u.test(value))return "";
 if(!/[㐀-鿿]/u.test(value)&&/[가-힣]/u.test(source))return "";
 // A literal number followed by a possessive suffix does not mean "century".
 // This is a general numeral/date sanity check, not a song-specific translation.
 if(/\d+\s*['’]s\b/i.test(source)&&/\d+\s*世紀/u.test(value))return "";
 // Detect leaked English pivot tokens (e.g. "s-pole" from ko->en->zh) not present in source.
 const leakedPivot=(value.match(/[a-zA-Z]+-[a-zA-Z]+/g)||[])
  .some(token=>!String(source||"").toLowerCase().includes(token.toLowerCase()));
 if(leakedPivot)return "";
 return value;
}
