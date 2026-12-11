// Sentence translation precedes lexical annotation. MyMemory translates
// sentences fluently and DOES NOT return word-to-word alignment. A Chinese
// word's absence from the sentence therefore cannot justify deleting it.
// Instead, attach a non-destructive evidence hint for UI/tooltips.
import {phraseEvidence} from "./sense-selection.js";
const CJK=/[㐀-鿿]/u;
export function lexicalContextEvidence(gloss,sentence){
 if(!CJK.test(gloss||"")||!CJK.test(sentence||""))return "unavailable";
 const score=phraseEvidence(gloss,sentence);
 if(score>=100)return "literal";
 if(score>0)return "partial";
 return "not-literal";
}
const hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
export function validateWordAnnotations(parts,sentence,{custom={}}={}){
 return parts.map(part=>{
  if(!part.gloss||(hasOwn(custom,part.text)&&custom[part.text])||part.source==="custom")return part;
  if(part.type==="loan")return part;
  const evidence=lexicalContextEvidence(part.gloss,sentence);
  if(part.type==="hanja")return part;
  if(part.translationSource!=="MyMemory")return part;
  // The Chinese meaning of a standalone word is not aligned to this sentence.
  // Preserve raw value for editing, but render only a verified gloss.
  return {...part,contextEvidence:evidence,unverifiedGloss:evidence!=="literal"};
 });
}
export function validateAnnotationLines(lines,translations,options={}){
 return lines.map((parts,i)=>validateWordAnnotations(parts,translations?.[i]?.text||"",options));
}
