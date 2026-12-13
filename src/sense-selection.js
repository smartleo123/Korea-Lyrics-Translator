import {applyStanzaSenses} from './stanza-sense.js';
import {annotateIdioms} from './idioms.js';
// Rank *attested* Traditional Chinese dictionary senses using the existing
// sentence translation. No AI alignment or song-specific answer tables.
// Ranking is deterministic: literal phrase > 2-char overlap > dictionary order.
const SEPARATOR=/[／/，,、；;]/u;
export function senseOptions(value){
 const out=[];
 for(const item of String(value||"").split(SEPARATOR)){
  const word=item.trim();
  if(word&&!out.includes(word))out.push(word);
 }
 return out;
}
const clean=value=>String(value||"").replace(/[\s\u200b\u3000，,。！？!?、；;（）()「」『』]/gu,"");
export function legacyPhraseEvidence(gloss,context=""){
 const sentence=clean(context),normalized=clean(gloss);
 if(!sentence||!normalized)return 0;
 if(sentence.includes(normalized))return 100+normalized.length;
 if(normalized.length>=2){
  const chars=[...normalized];
  const bigrams=chars.slice(0,-1).map((_,i)=>chars.slice(i,i+2).join(""));
  const hits=bigrams.filter(b=>sentence.includes(b)).length;
  if(hits)return 10+hits/bigrams.length;
 }
 return 0;
}
// Whitespace can be typography, but punctuation marks a boundary. Never
// manufacture a matching word or bigram by joining unrelated clauses.
const clauses=value=>String(value||"").normalize("NFKC").split(/[\p{P}\p{S}\r\n]+/u).map(x=>x.replace(/[\s\u200b\u3000]/gu,"")).filter(Boolean);
export function phraseEvidence(gloss,context=""){
 const segments=clauses(context), parts=clauses(gloss);
 if(!segments.length||!parts.length)return 0;
 const chars=parts.flatMap(p=>[...p]);
 if(parts.length===1&&segments.some(x=>x.includes(parts[0])))return 100+chars.length;
 const bigrams=[...new Set(parts.flatMap(p=>[...p].slice(0,-1).map((_,i)=>[...p].slice(i,i+2).join(""))))];
 if(!bigrams.length)return 0;
 const hits=bigrams.filter(b=>segments.some(x=>x.includes(b))).length;
 return hits?10+hits/bigrams.length:0;
}
export function selectSense(options,context="",songContext=""){
 const senses=[...new Set(options.flatMap(x=>senseOptions(x)))].filter(x=>x&&!/^[?？]/u.test(x));
 if(!senses.length)return "";
 const scoreAgainst=ctx=>{
  const text=String(ctx||"");
  if(!text)return {winner:senses[0],best:0};
  let winner=senses[0],best=0;
  for(const gloss of senses){
   const score=phraseEvidence(gloss,text);
   if(score>best){best=score;winner=gloss;}
  }
  return {winner,best};
 };
 const lineMatch=scoreAgainst(context);
 if(lineMatch.best>0)return lineMatch.winner;
 return senses[0];
}
// Run on every produced annotation (including built-in entries), but leave
// custom edits and verified Hanja spellings intact.
export function selectLineGlosses(lines,translations=[],{joinLines=false,topics=null,semantics=null}={}){
 const selectedLines=lines.map((parts,i)=>annotateIdioms(parts.map(part=>{
  if(part.source==="custom"||part.type==="hanja"||!part.gloss)return part;
  const original=part.rawGloss||part.gloss;
  const selected=selectSense([original],translations[i]?.text||"");
  return selected&&selected!==part.gloss
   ?{...part,gloss:selected,rawGloss:original,translationSource:part.translationSource}:part;
 }),translations[i]?.text||"",phraseEvidence,joinLines?lines[i-1]:undefined));
 return applyStanzaSenses(selectedLines,translations,topics,joinLines,phraseEvidence,semantics);
}
