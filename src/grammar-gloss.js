import {predicateGlosses} from "./predicate-gloss.js";
// Apply Korean grammatical evidence *before* generic noun dictionary lookup.
// Rules are about productive grammatical constructions, not song-specific translations.
const HANGUL=/^[가-힣]+$/u;
const PREDICATE=/^(?:VV|VA|VX|VCP|VCN)$/;
// Only interpret these units after a numeric determiner and an NNB tag.
const COUNTERS=new Map(Object.entries({
 개:"個",명:"名",번:"次",시:"點",달:"個月",살:"歲",마리:"隻",장:"張",잔:"杯",
 권:"本",대:"台",시간:"小時",가지:"種",송이:"朵",줄:"行",채:"棟",벌:"套",곡:"首",편:"部"
}));
const SURFACES=new Map([
 ["난",{gloss:"我",lemma:"나",type:"NP"}],
 ["넌",{gloss:"你",lemma:"너",type:"NP"}],
 ["게",{gloss:"事",lemma:"것",type:"NNB"}],
 ["걸",{gloss:"事",lemma:"것",type:"NNB"}],
 ["안",{gloss:"不",lemma:"안",type:"MAG"}],
 ["수",{gloss:"可能",lemma:"수",type:"NNB"}],
 ["내",{gloss:"我的",lemma:"나",type:"POSSESSIVE"}],
 ["네",{gloss:"你的",lemma:"너",type:"POSSESSIVE"}],
 ["말고",{gloss:"不要",lemma:"말다",type:"NEGATIVE-AUX"}],
 ["돼",{gloss:"行",lemma:"되다",type:"NEGATED-PREDICATE"}],
 ["저",{gloss:"那",lemma:"저",type:"DEMONSTRATIVE"}],
 ["자",{gloss:"來吧",lemma:"자",type:"INTERJECTION"}],
 ["줘",{gloss:"給",lemma:"주다",type:"GIVE-AUX"}],
 ["편의",{gloss:"部",lemma:"편",type:"COUNTER"}]
]);
function validSortedTokens(tokens){
 return (tokens||[])
  .filter(t=>Number.isInteger(t.start)&&Number.isInteger(t.end)&&t.end>t.start)
  .sort((a,b)=>a.start-b.start||a.end-b.end);
}
function nearby(sorted,start,end,dir){
 if(dir<0){
  for(let i=sorted.length-1;i>=0;i--)if(sorted[i].end<=start)return sorted[i];
  return undefined;
 }
 return sorted.find(t=>t.start>=end);
}
function partTokens(sorted,start,end){
 return sorted.filter(t=>t.start>=start&&t.end<=end);
}
function grammarMatch(part,sortedTokens,spanStart,spanEnd,sourceChars){
 const rule=SURFACES.get(part.text)||
   (/^수[가은는을를]$/u.test(part.text)?SURFACES.get("수"):null);

 const local=partTokens(sortedTokens,spanStart,spanEnd);
 const previous=nearby(sortedTokens,spanStart,spanEnd,-1);
 const next=nearby(sortedTokens,spanStart,spanEnd,1);
 const pos=local.map(t=>t.pos||"");
 const before=sourceChars.slice(0,spanStart).join("");
 if(previous?.pos==="MM"&&/^(한|두|세|네|몇|여러|다섯|여섯|일곱|여덟|아홉|열|스무)$/.test(previous.text)&&
    local.length===1&&local[0].pos==="NNB"&&local[0].text===part.text&&COUNTERS.has(part.text)&&
    /^\s*$/u.test(sourceChars.slice(previous.end,spanStart).join(""))){
  return {lemma:part.text,gloss:COUNTERS.get(part.text)};
 }
 if((part.text==="날"||part.text==="널")&&local.some(t=>t.pos==="JKO")){
  const root=local.find(t=>t.pos==="NP");
  if(root?.text==="나"||root?.text==="너")return {lemma:root.text,gloss:root.text==="나"?"我":"你"};
 }
 if(part.text==="네"&&pos.includes("MM")&&next?.pos==="NNB"&&
    COUNTERS.has(next.text)&&
    /^\s*$/u.test(sourceChars.slice(spanEnd,next.start).join("")))return {lemma:"넷",gloss:"四"};
 if(!rule)return null;
 if(rule.type==="DEMONSTRATIVE"){
  if(pos.includes("MM")||(next&&/^(NNG|NNP|MAG)$/.test(next.pos||"")&&/^\s/u.test(sourceChars.slice(spanEnd).join(""))&&!pos.includes("NP")))return rule;
 }
 if(rule.type==="INTERJECTION"&&pos.includes("IC"))return rule;
 if(rule.type==="GIVE-AUX"&&local.some(t=>t.text==="주"&&/^(VV|VX)$/.test(t.pos||"")))return rule;
 if(rule.type==="COUNTER"&&local.some(t=>t.text==="편"&&t.pos==="NNB")&&local.some(t=>t.text==="의"&&t.pos==="JKG"))return rule;
 if(rule.type==="NEGATIVE-AUX"){
  if(/지\s*$/u.test(before)&&
     (pos.includes("VX")||pos.includes("VV")||pos.includes("EC")||!pos.length))return rule;
 }
 if(rule.type==="NEGATED-PREDICATE"){
  if(/(?:^|\s)안\s+$/u.test(before)&&
    (pos.some(x=>PREDICATE.test(x))||!pos.length))return rule;
 }
 if(rule.type==="POSSESSIVE"){
  if(pos.includes("IC"))return null;
  // Possessive determiners before an attested noun are not the pronoun "I".
  if(next&&/^(?:NNG|NNP|NNB|XR)$/.test(next.pos||""))return rule;
 }
 if(rule.type==="NP"){
  // Confirmed pronouns or contractions in independent clause position.
  // Avoid reinterpreting e.g. a proper name ending in the same syllable.
  const atClauseStart=/^[\s"'“”‘’([{]*$/u.test(before)||
    /[,，。!?！？\n]\s*$/u.test(before);
  const followedByClause=!!next&&(PREDICATE.test(next.pos||"")||next.pos==="NP"||next.pos==="JX");
  if(pos.some(x=>x==="NP") || (atClauseStart&&followedByClause))return rule;
 }
 if(rule.type==="MAG"){
  // The adverbial negation 안 typically occurs directly before a predicate.
  if(pos.includes("MAG")||(next&&PREDICATE.test(next.pos||"")))return rule;
 }
 if(rule.type==="NNB"){
  if(pos.includes("NNB"))return rule;
  // Korean bound noun after an adnominal verb/adjective modifier.
  if(previous?.pos==="ETM")return rule;
  // If Garu has recognized a bound noun with inflected case markers.
  if(local.some(t=>t.pos==="NNB"||
     (["JKS","JX","JKO"].includes(t.pos)&&previous?.pos==="ETM")))return rule;
 }
 return null;
}
export function applyGrammarGlosses(parts,tokens=[],source=parts.map(p=>p.text).join("")){
 const sortedTokens=validSortedTokens(tokens);
 const sourceChars=[...source];
 let position=0;
 return predicateGlosses(parts,sortedTokens,sourceChars).map(part=>{
  const start=position,end=start+[...part.text].length;position=end;
  if(!HANGUL.test(part.text)||part.source==="custom"||part.source==="grammar"||part.source==="grammar-evidence"||part.derivedLemma)return part;
  const rule=grammarMatch(part,sortedTokens,start,end,sourceChars);
  if(!rule)return part;
  // Strong morphosyntactic evidence beats a dictionary homograph, even Hanja.
  return {...part,type:"native",gloss:rule.gloss,lemma:rule.lemma,
   source:"grammar-evidence",translationSource:"grammar-evidence"};
 });
}
// Preserve morphosyntactic input for educational regression tests.
export function isGrammaticalReading(text,tokens,source=text){
 const utf16Offset=source.indexOf(text);
 if(utf16Offset<0)return false;
 const start=[...source.slice(0,utf16Offset)].length;
 return !!grammarMatch({text},validSortedTokens(tokens),start,start+[...text].length,[...source]);
}
