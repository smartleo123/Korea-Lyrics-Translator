import {argumentFrame} from './predicate-context.js';
// Optional no-key Korean->Chinese learner dictionary; on-demand shards only.
// Data: Korean Basic Dictionary / basickorean-vocab, CC BY-SA 2.0 KR.
// A dictionary meaning is never evidence of a Sino-Korean Hanja origin.
import {predicateAnchor,supplementGloss} from "./gloss-refinement.js";
import {contextSenses,contextualGloss,resolveHomograph,preferKorean,koreanPreference} from "./context-ranker.js";
import {rankDiscriminativeSenses,validSense} from "./korean-sense.js";
import {senseOptions,phraseEvidence,legacyPhraseEvidence} from "./sense-selection.js";
import {collectDictionaryOptions,pickDictionaryOption,bestPriorLabel} from "./dictionary-evidence.js";
export const DICTIONARY_SOURCE="https://github.com/basickorean/basickorean-vocab";
export const DICTIONARY_REVISION="01516acf2c5c9796e3ccfe2b89b1d75a7536b5a1";
export const LOCAL_DICTIONARY="./krdict/"+DICTIONARY_REVISION+"/";
export const DICTIONARY_BASE=import.meta.env?.BASE_URL ? LOCAL_DICTIONARY+"shards/tr/zh/" : "https://cdn.jsdelivr.net/gh/basickorean/basickorean-vocab@"+DICTIONARY_REVISION+"/shards/tr/zh/";
const SHARD_CACHE=new Map();
// Bound the number of downloaded syllable groups held in memory. Entries are
// promises, so concurrent lines share exactly one request per shard.
const CACHE_CAPACITY=48;
function remember(key,promise){
 SHARD_CACHE.delete(key);
 SHARD_CACHE.set(key,promise);
 while(SHARD_CACHE.size>CACHE_CAPACITY)
  SHARD_CACHE.delete(SHARD_CACHE.keys().next().value);
}

let openCCPromise;
const HANGUL=/^[가-힣]+$/u;
const hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
// Existing generic glosses are priors, not immutable answers. Only replace
// them when an attested dictionary label has strictly stronger line evidence.
const revisable=p=>p.type==="native"&&p.source!=="custom"&&p.source!=="grammar-evidence"&&
 ["lexicon","garu-lemma","garu-compound","curated"].includes(p.translationSource||p.source);
export function preferAttestedGloss(existing,candidate,context){
 return validSense(candidate)&&(!existing||!validSense(existing)||
  (phraseEvidence(candidate,context)>=100&&phraseEvidence(candidate,context)>phraseEvidence(existing,context)));
}
export function keyForLemma(lemma){
 if(!HANGUL.test(lemma))return null;
 return [...lemma][0].codePointAt(0).toString(16);
}
export function legacyDictionaryGloss(translation,convert=x=>x,context="",songContext=""){
 if(!Array.isArray(translation))return "";
 const options=[];
 function visit(value){
  if(!Array.isArray(value))return;
  if(value.length>=2&&typeof value[0]==="string"&&typeof value[1]==="string"){
   const label=value[0].trim(),description=value[1].trim();
   if(label&&label.length<=100&&/[\u3400-\u9fff]/u.test(label)){
    for(const option of senseOptions(label)){
     if(validSense(option)&&!options.some(x=>x.label===option))options.push({label:option,description});
    }
   }
   return;
  }
  for(const item of value)visit(item);
 }
 visit(translation);
 if(!options.length)return "";
 try{
  const converted=options.map(item=>({
    label:convert(item.label),description:convert(item.description)
   })).filter(x=>typeof x.label==="string"&&x.label.trim()&&[...x.label].length<=32);
  if(!converted.length)return "";
  // The dictionary definition can carry the exact contextual synonym even
  // when the concise headword gloss does not (e.g. "intelligent" vs "clear").
  const rankOptions=ctx=>{
   let winner=converted[0],best=0;
   if(!ctx)return {winner,best};
   for(const option of converted){
    const primary=legacyPhraseEvidence(option.label,ctx);
    // A definition match is weaker than a literal headword match, but should
    // still outrank the dictionary's first unrelated sense.
    const secondary=legacyPhraseEvidence(option.description,ctx);
    const rank=primary>=100?primary+100:Math.max(primary,secondary>=100?45:secondary?5+secondary/10:0);
    if(rank>best){best=rank;winner=option;}
   }
   return {winner,best};
  };
  const linePick=rankOptions(context);
  const pick=linePick;
  return pick.winner.label.trim().slice(0,40);
 }catch{return "";}
}
export function dictionaryGloss(translation,convert=x=>x,context="",songContext=""){
 try{return pickDictionaryOption(collectDictionaryOptions(translation,convert),convert(context));}catch{return "";}
}
export function previousDictionaryGloss(translation,convert=x=>x,context=""){
 try{return pickDictionaryOption(collectDictionaryOptions(translation,convert),convert(context),legacyPhraseEvidence);}catch{return "";}
}
// Identical pinned source, not a second dictionary with incompatible senses.
export function pinnedMirror(baseUrl){
 const prefix="https://cdn.jsdelivr.net/gh/basickorean/basickorean-vocab@"+DICTIONARY_REVISION+"/";
 if(!baseUrl.startsWith(prefix))return null;
 const suffix=baseUrl.slice(prefix.length);
 return ["shards/tr/zh/","shards/core/"].includes(suffix)
  ?"https://raw.githubusercontent.com/basickorean/basickorean-vocab/"+DICTIONARY_REVISION+"/"+suffix:null;
}
export function getDictionaryConverter(){
 if(!openCCPromise)openCCPromise=import("opencc-js").then(module=>
  module.Converter({from:"cn",to:"tw"})
 ).catch(error=>{openCCPromise=null;throw error;});
 return openCCPromise;
}
export async function dictionaryShard(key,{fetcher=fetch,signal,baseUrl=DICTIONARY_BASE,timeoutMs=10000,retries=1}={}){
 if(!/^[a-f0-9]{4,6}$/.test(key))return null;
 if(signal?.aborted)throw Error("詞典查詢已取消");
 // Sharing a pending Promise deduplicates duplicate words and repeated song lines.
 const cacheKey=baseUrl+key;
 if(!SHARD_CACHE.has(cacheKey)){
  const controller=new AbortController();
  let pending;
  const evict=()=>{if(pending&&SHARD_CACHE.get(cacheKey)===pending)SHARD_CACHE.delete(cacheKey);};
  const onAbort=()=>{evict();controller.abort();};
  signal?.addEventListener("abort",onAbort,{once:true});
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  pending=(async()=>{
   try{
    const mirror=pinnedMirror(baseUrl);
    const origins=mirror?[baseUrl,mirror]:[baseUrl];
    let lastError;
    for(const origin of origins){
     for(let attempt=0;attempt<=retries;attempt++){
      if(controller.signal.aborted)throw lastError||Error("Dictionary aborted");
      try{
       const response=await fetcher(origin+key+".json",{signal:controller.signal});
       if(!response.ok){
        const error=Error("Dictionary HTTP "+response.status);
        lastError=error;
        if(![429,500,502,503,504].includes(response.status))break;
        continue;
       }
       const data=await response.json();
       if(!data||Array.isArray(data)||typeof data!=="object")throw Error("Invalid dictionary shard");
       return data;
      }catch(error){lastError=error;if(controller.signal.aborted)throw error;}
     }
    }
    throw lastError||Error("Dictionary unavailable");
   }finally{
    clearTimeout(timer);
    signal?.removeEventListener("abort",onAbort);
   }
  })();
  remember(cacheKey,pending);
  pending.catch(evict);
 }else{
  // Recently used shards stay resident; seldom used shards are evicted.
  remember(cacheKey,SHARD_CACHE.get(cacheKey));
 }
 return SHARD_CACHE.get(cacheKey);
}
export function restoreDictionaryAnnotations(nextLines,previousLines=[],custom={}){
 if(!Array.isArray(previousLines)||!previousLines.length)return nextLines;
 for(let i=0;i<nextLines.length&&i<previousLines.length;i++){
  // Context-sensitive results are valid only for the identical source line.
  if(nextLines[i].map(p=>p.text).join("")!==previousLines[i].map(p=>p.text).join(""))continue;
  const prevByPos=new Map();
  let prevOffset=0;
  for(const part of previousLines[i]||[]){
   const key=prevOffset+":"+part.text;
   if(part.translationSource==="KRDICT"||part.translationSource==="KRDICT-inflection"||part.dictionaryEvidence){
    prevByPos.set(key,part);
   }
   prevOffset+=part.text.length;
  }
  if(!prevByPos.size)continue;
  let offset=0;
  for(const part of nextLines[i]||[]){
   const key=offset+":"+part.text;
   offset+=part.text.length;
   if(part.source==="custom"||hasOwn(custom,part.text))continue;
   const prev=prevByPos.get(key);
   if(!prev||!prev.gloss)continue;
   if(part.derivedLemma&&part.derivedLemma===prev.lemma){
    const {type,gloss,choices,contextGloss,lemma,translationSource,derivedEvidence}=prev;
    Object.assign(part,{type,gloss,choices,contextGloss,lemma,translationSource,derivedEvidence});
   }else if(prev.dictionaryEvidence?.hanja&&part.type==="hanja"){
    Object.assign(part,resolveHomograph(part,prev.dictionaryEvidence,prev.dictionaryEvidence.context));
   }else if(prev.translationSource==="KRDICT-inflection"){
    part.type=prev.type;
    part.source=prev.source;
    part.gloss=prev.gloss;
    if(prev.lemma)part.lemma=prev.lemma;
    part.translationSource=prev.translationSource;
   }else if((prev.translationSource==="KRDICT"||prev.dictionaryEvidence)&&(!part.gloss||revisable(part))&&["native","unknown","ambiguous"].includes(part.type)&&part.source!=="grammar"){
    part.gloss=prev.gloss;
    if(prev.lemma)part.lemma=prev.lemma;
    part.translationSource=prev.translationSource;
    if(prev.dictionaryEvidence){part.dictionaryEvidence=prev.dictionaryEvidence;delete part.rawGloss;}
   }
  }
 }
 return nextLines;
}
export async function fillDictionaryGlosses(lines,{
 fetcher=fetch,signal,converter,onProgress=()=>{},contexts=[],baseUrl=DICTIONARY_BASE,maxShards=Infinity,concurrency=4,koreanContext=false,morphologies=[],joinLines=false
}={}){
 const candidates=[];
 for(let i=0;i<lines.length;i++)for(const part of lines[i]){
  if(part.derivedLemma&&part.source!=="custom"){
   candidates.push({part,line:i,lookups:[part.derivedLemma,part.text]});
   continue;
  }
  if(part.type==="hanja"&&part.source==="dictionary"&&baseUrl===DICTIONARY_BASE&&HANGUL.test(part.text)){
   candidates.push({part,line:i,lookups:[part.text]});
   continue;
  }
  if(!["native","unknown","ambiguous"].includes(part.type)||(part.gloss&&!revisable(part))||part.source==="custom"||part.source==="grammar"||!HANGUL.test(part.text))continue;
  const lookups=[part.lemma,part.text].filter(word=>typeof word==="string"&&HANGUL.test(word));
  if(lookups.length)candidates.push({part,line:i,lookups:[...new Set(lookups)]});
 }
 if(!candidates.length)return {matched:0,total:0,failed:0,skippedShards:0};
 const allKeys=[...new Set(candidates.flatMap(c=>c.lookups.map(keyForLemma).filter(Boolean)))];
 // Never silently drop the 33rd+ distinct initial syllable of a long song.
 const limit=Number.isFinite(maxShards)?Math.max(0,Math.trunc(maxShards)):allKeys.length;
 const keys=allKeys.slice(0,limit),skippedShards=allKeys.length-keys.length;
 const starts=new Map();
 const sources=lines.map(parts=>{
  let offset=0;
  return parts.map(p=>{
   starts.set(p,offset);
   offset+=[...p.text].length;
   return p.text;
  }).join("");
 });
 const derivedKeys=new Set(candidates.filter(c=>c.part.derivedLemma).map(c=>keyForLemma(c.part.derivedLemma)));
 const lookupsByKey=new Map();
 for(const {lookups} of candidates)for(const word of lookups){
  const key=keyForLemma(word);
  if(!lookupsByKey.has(key))lookupsByKey.set(key,new Set());
  lookupsByKey.get(key).add(word);
 }
 const shards=new Map(),cores=new Map();let failed=0,completed=0,next=0;
 async function worker(){
  while(next<keys.length&&!signal?.aborted){
   const key=keys[next++];
   try{shards.set(key,await dictionaryShard(key,{fetcher,signal,baseUrl}));
    const ambiguous=derivedKeys.has(key)||[...lookupsByKey.get(key)].some(word=>{
     const groups=shards.get(key)?.[word];
     return Array.isArray(groups)&&(groups.length>1||groups[0]?.length>1);
    });
    if(ambiguous&&baseUrl===DICTIONARY_BASE){
     const coreBase=DICTIONARY_BASE.replace("/tr/zh/","/core/");
     cores.set(key,await dictionaryShard(key,{fetcher,signal,baseUrl:coreBase}));
    }
   }catch{failed++;}
   onProgress({completed:++completed,total:keys.length,failed});
  }
 }
 await Promise.all(Array.from({length:Math.min(Math.max(1,concurrency),keys.length)},worker));
 if(signal?.aborted)return {matched:0,total:candidates.length,failed,skippedShards,aborted:true};
 const convert=converter||await getDictionaryConverter().catch(()=>null);
 if(!convert)return {matched:0,total:candidates.length,failed:failed+1,skippedShards};
 let matched=0;
 for(const {part,lookups,line} of candidates){
  for(const word of lookups){
   const translations=shards.get(keyForLemma(word))?.[word];
   const context=contexts[line]?.text||"";
   const normalized=convert(context);
   let options=collectDictionaryOptions(translations,convert);
   let gloss=pickDictionaryOption(options,normalized);
   const senses=contextSenses(cores.get(keyForLemma(word))?.[word],translations,convert);
   // Single-sense words do not request a Korean core shard. Keep their
   // aligned Chinese synonyms available for the same refinement as in CI.
   if(!senses.length&&Array.isArray(translations)&&translations.length===1&&translations[0]?.length===1&&options.length){
    senses.push({labels:options.map(o=>o.label),description:options[0].description,examples:[]});
   }
   const frame=argumentFrame(word,part.lexicalPos,line,sources,morphologies,joinLines,starts.get(part));
   const source=frame?.continued?frame.phrase+" "+sources[line]:sources[line];
   const anchor=frame?.continued?frame.anchor:predicateAnchor(word,part.lexicalPos,morphologies[line]);
   const first=morphologies[line]?.[0];
   const fragment=Boolean(frame?.continued||(['VV','VA'].includes(first?.pos)&&first.text+'다'===word));
   const evidence={options,context,normalize:convert,senses,anchor,frame,fragment,pos:part.lexicalPos,lemma:word,source};
   evidence.preference=koreanPreference(evidence,morphologies[line]);
   if(word===part.derivedLemma){
    if(senses.some(s=>s.pos)){
     const pos=part.lexicalPos==="VA"?"형용사":"동사";
     const allowed=new Set(senses.filter(s=>s.pos===pos).flatMap(s=>s.labels));
     options=options.filter(o=>allowed.has(o.label));
     gloss=pickDictionaryOption(options,normalized);
    }
    if(!gloss)continue;
    part.lemma=word;
    part.derivedEvidence={options,normalize:convert};
    // A noun homograph is weak evidence for the origin of a derived verb.
    const entries=cores.get(keyForLemma(word))?.[part.text];
    const nouns=Array.isArray(entries)?entries.filter(e=>e?.p==="명사"):[];
    if(part.type==="hanja"&&nouns.length===1){
     part.contextGloss=gloss;
    }else{
     if(part.type==="hanja")part.choices=[part.gloss];
     part.type="ambiguous";
     part.gloss=gloss;
    }
    part.translationSource="KRDICT";
    matched++;break;
   }
   if(part.type==="hanja"){
    if(senses.length>1)Object.assign(part,resolveHomograph(part,{...evidence,hanja:part.gloss},context));
    break;
   }
   gloss=contextualGloss(senses,word,source,normalized,gloss,fragment);
   if(gloss&&koreanContext)gloss=rankDiscriminativeSenses(translations,cores.get(keyForLemma(word))?.[word],word,lines[line].map(p=>p.text).join(""),convert,normalized,gloss,phraseEvidence,senseOptions,{pos:part.lexicalPos,roots:(morphologies[line]||[]).filter(t=>/^(NNG|NNP|VV|VA|MAG)$/.test(t.pos)).map(t=>t.text)});
   if(!gloss)continue;
   const result=preferKorean(supplementGloss(gloss,normalized,evidence),evidence,normalized,bestPriorLabel(part.rawGloss||part.gloss,normalized,convert));
   gloss=result.gloss;
   // Only vocabulary that was genuinely missing is filled by this dictionary.
   const prior=part.rawGloss||part.gloss||"",priorSource=part.translationSource||part.source;
   if(part.gloss&&result.provider!=="KRDICT-ko"&&!preferAttestedGloss(convert(bestPriorLabel(prior,normalized,convert)),gloss,normalized)){
    // Preserve the attested choices even when the existing prior wins; a
    // later user edit can supply the evidence that was originally missing.
    if(options.length&&!part.dictionaryEvidence)part.dictionaryEvidence={...evidence,prior,priorSource};
    // The analyzer-attested lemma has priority over a homographic surface.
    // A prior winning this comparison does not mean the lemma was absent.
    break;
   }
   part.dictionaryEvidence={...evidence,prior,priorSource};
   delete part.rawGloss;
   part.gloss=gloss;
   part.lemma=word;
   part.translationSource=result.provider;
   matched++;break;
  }
 }
 return {matched,total:candidates.length,failed,skippedShards};
}
