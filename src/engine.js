// Alignment and etymology classification for Garu morphology tokens.
// No guessed Chinese characters: ambiguous Hanjas remain explicitly ambiguous.
const GRAMMAR=/^(?:J|E)/;
const NATIVE_POS=new Set(["VV","VA","VX","VCP","VCN","NP","NR","MAG","MAJ","IC","MM","NNB","XSV","XSA","XSN","SP","SF","SS","SE","SO","SW","SN"]);
const NOUN_POS=new Set(["NNG","NNP","XR","XPN"]);
export function segmentByOffsets(text,tokens=[]) {
  // Garu offsets are Unicode code points, not JavaScript UTF-16 offsets.
  const cp=[...text]; const boundaries=[0];let offset=0;
  for(const char of cp){offset+=char.length;boundaries.push(offset);}
  const spans=new Map();
  for(const t of tokens){
    const start=Number(t.start),end=Number(t.end);
    if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>cp.length||start>=end)continue;
    const a=boundaries[start],b=boundaries[end],key=a+":"+b;
    if(!spans.has(key))spans.set(key,{start:a,end:b,morphs:[]});
    spans.get(key).morphs.push(t);
  }
  const sorted=[...spans.values()].sort((a,b)=>a.start-b.start||b.end-a.end);
  // Conjugated morphemes may overlap in Kiwi (shared syllables).
  // Keep all evidence in one non-overlapping display span.
  const merged=[];
  for(const group of sorted){
    const last=merged.at(-1);
    if(last&&group.start<last.end){last.end=Math.max(last.end,group.end);last.morphs.push(...group.morphs);}
    else merged.push({...group,morphs:[...group.morphs]});
  }
  const result=[];let cursor=0;
  for(const group of merged){
    if(group.start<cursor)continue;
    if(group.start>cursor)result.push({surface:text.slice(cursor,group.start),morphs:[]});
    result.push({surface:text.slice(group.start,group.end),morphs:group.morphs});
    cursor=group.end;
  }
  if(cursor<text.length)result.push({surface:text.slice(cursor),morphs:[]});
  return result;
}
const hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
export function classifyHeadword(word,pos,hanjaMap,curated={}) {
  const curatedEntry=hasOwn(curated,word)?curated[word]:null;
  if(curatedEntry&&(curatedEntry.source==="custom"||curatedEntry.type!=="hanja"||NOUN_POS.has(pos)))
  return {...curatedEntry,source:curatedEntry.source==="custom"?"custom":"curated"};
  if(/^[a-z]/i.test(word)||pos==="SL")return {type:"loan",gloss:"",source:"pos"};
  if(pos&&(GRAMMAR.test(pos)||NATIVE_POS.has(pos)))return {type:"native",gloss:"",source:"pos"};
  // A homographic Hanja dictionary entry is not proof for verbs, adjectives,
  // conjugated endings or unanalysed lyric text. Prefer missing a Hanja
  // annotation over inventing a false etymology.
  if(!NOUN_POS.has(pos))return {type:pos?"native":"unknown",gloss:"",source:pos?"pos-inferred":"no-analysis"};
  const options=hanjaMap.get(word)||[];
  if(options.length===1)return {type:"hanja",gloss:options[0],source:"dictionary"};
  if(options.length>1)return {type:"ambiguous",gloss:"",choices:options,source:"dictionary"};
  // Unknown lexical nouns are normally rendered as ordinary Hangul, not
  // as alarming "unconfirmed" just because the Hanja dictionary lacks them.
  return {type:"native",gloss:"",source:"pos-inferred"};
}
const CONTENT_POSTPOSITIONS=new Map([
 ["같이","像"],["처럼","像"],["만큼","程度"],["대로","照著"],["보다","比"],["부터","從"],["까지","到／甚至"]
]);
function postpositionToken(rest,morphs){
 const postGloss=CONTENT_POSTPOSITIONS.get(rest);
 if(postGloss&&morphs.some(m=>m.text===rest&&/^(?:JKB|JX)$/.test(m.pos||""))){
  return {text:rest,type:"native",gloss:postGloss,source:"grammar-evidence",translationSource:"grammar-evidence"};
 }
 return {text:rest,type:"native",gloss:"",source:"grammar"};
}
export function annotateSpan(span,hanjaMap,curated={}) {
 const surface=span.surface;
 if(!/[가-힣A-Za-z]/.test(surface))return [{text:surface,type:"plain",gloss:""}];
 const customEntry=hasOwn(curated,surface)?curated[surface]:null;
 if(customEntry?.source==="custom")return [{text:surface,...customEntry}];
 if(!/[가-힣]/.test(surface))return [{text:surface,type:"loan",gloss:""}];
 // Split mixed Latin+Hangul tokens (e.g. Routine도, attitude까지, N극, S극같이)
 // so trailing Korean nouns/particles are not swallowed as purple loanwords.
 if(/[A-Za-z]/.test(surface)){
  const runs=surface.match(/([가-힣]+|[A-Za-z][A-Za-z0-9'_’\-]*|[^가-힣A-Za-z]+)/g)||[surface];
  if(runs.length>1){
   const hangulRuns=runs.filter(r=>/[가-힣]/.test(r));
   const hangulMorphs=(span.morphs||[]).filter(m=>m.pos!=="SL"&&!/^[A-Za-z0-9'_’\-]+$/.test(String(m.text||"")));
   return runs.flatMap((run,idx)=>{
    if(!/[가-힣]/.test(run))return annotateSpan({surface:run,morphs:[]},hanjaMap,curated);
    const subMorphs=hangulRuns.length===1?hangulMorphs:hangulMorphs.filter(m=>m.text&&run.includes(m.text));
    const parts=annotateSpan({surface:run,morphs:subMorphs},hanjaMap,curated);
    if(idx>0&&parts.length===1&&!parts[0].gloss&&subMorphs.length&&subMorphs.every(m=>GRAMMAR.test(m.pos||""))){
     return [postpositionToken(run,subMorphs)];
    }
    return parts;
   });
  }
 }
 const morphs=span.morphs||[];
 const main=morphs.find(m=>!/^(J|E)/.test(m.pos||""))||morphs[0];
 const pos=main?.pos;
 // Standalone grammatical spans are common with Kiwi: use attested
 // postpositions directly, and do not send case markers/endings to word MT.
 if(morphs.length&&morphs.every(m=>GRAMMAR.test(m.pos||"")))
  return [postpositionToken(surface,morphs)];
 // A complete morpheme with grammatical POS must not be converted to Hanja.
 if(pos&&(GRAMMAR.test(pos)||NATIVE_POS.has(pos))){
  const hint=hasOwn(curated,surface)?curated[surface]:null;
  // Grammatical evidence must outrank a coincidental curated Hanja homograph.
  return [{text:surface,...(hint?.type==="native"?{...hint,type:"native"}:{type:"native",gloss:"",source:"pos"})}];
 }
 const conjugated=morphs.some(m=>/^(VV|VA|VX|VCP|VCN|E)/.test(m.pos||""));
 // A lexicon hit for the written surface does not overrule verbal morphology.
 // POS evidence for a genuine particle outranks a coincident full-string
 // Sino-Korean headword (e.g. a noun+도 must not turn into another noun).
 const containsParticle=morphs.some(m=>/^(JKS|JKO|JKB|JKG|JX|JC)$/.test(m.pos||""));
 if(containsParticle){
  const roots=morphs.filter(m=>NOUN_POS.has(m.pos)&&/^[가-힣]+$/.test(String(m.text||"")))
   .filter(m=>surface.startsWith(m.text)&&m.text.length<surface.length)
   .sort((a,b)=>b.text.length-a.text.length);
  for(const root of roots){
   const rest=surface.slice(root.text.length);
   const classified=classifyHeadword(root.text,root.pos,hanjaMap,curated);
   if(classified.type==="hanja"||classified.source==="curated"||classified.source==="custom"){
    return [{text:root.text,...classified},postpositionToken(rest,morphs)];
   }
   const restPart=postpositionToken(rest,morphs);
   if(restPart.gloss&&!hasOwn(curated,surface)&&!(hanjaMap.get(surface)?.length)){
    return [{text:root.text,...classified},restPart];
   }
  }
 }
 const exact=classifyHeadword(surface,conjugated?"VV":pos,hanjaMap,curated);
 if(exact.type==="hanja"||exact.type==="ambiguous"||exact.source==="curated")
   return [{text:surface,...exact}];
 // Use Garu morphs to distinguish nominal roots and particle/endings.
 const roots=morphs.filter(m=>NOUN_POS.has(m.pos)&&/^[가-힣]+$/.test(String(m.text||"")))
  .map(m=>({text:m.text,pos:m.pos})).filter(m=>surface.startsWith(m.text))
  .sort((a,b)=>b.text.length-a.text.length);
 for(const root of roots){
   if(root.text.length===surface.length)continue;
   const classification=classifyHeadword(root.text,root.pos,hanjaMap,curated);
   if(classification.type!=="unknown"&&classification.source!=="pos-inferred"){
     const rest=surface.slice(root.text.length);
     return [{text:root.text,...classification},{text:rest,type:"native",gloss:"",source:"grammar"}];
   }
 }
 // No suffix splitting based on dictionary coincidence. Only Garu-attested\n // nominal stems above may be separated from particles.\n // If the analyzer classifies a word as an ordinary noun/verb, default to
 // white Hangul without an invented Chinese gloss.
 return [{text:surface,...exact}];
}
export function annotateLine(text,tokens,hanjaMap,curated={}){
  const spans=segmentByOffsets(text,tokens);
  return spans.flatMap(span=>{
    if(span.morphs.length)return annotateSpan(span,hanjaMap,curated);
    const runs=span.surface.match(/([가-힣]+|[a-zA-Z][a-zA-Z0-9'_’\-]*|[^가-힣a-zA-Z]+)/g)||[];
    return runs.flatMap(s=>annotateSpan({surface:s,morphs:[]},hanjaMap,curated));
  });
}
