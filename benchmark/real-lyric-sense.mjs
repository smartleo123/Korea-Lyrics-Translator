// Reference-free shadow comparison on real lyrics. Never persist source text,
// translated text, lemmas, labels or occurrence-level scores.
import {dictionaryShard,dictionaryGloss,keyForLemma,DICTIONARY_BASE} from '../src/krdict.js';
import {phraseEvidence,senseOptions} from '../src/sense-selection.js';
import {rankOccurrenceSenses} from '../src/occurrence-sense.js';
export const emptyShadow=()=>({attempted:0,evaluated:0,changed:0,missingContext:0,unavailable:0,reasons:{}});
export function mergeShadow(a,b){
 for(const k of ['attempted','evaluated','changed','missingContext','unavailable'])a[k]+=b[k]||0;
 for(const [k,v] of Object.entries(b.reasons||{}))a.reasons[k]=(a.reasons[k]||0)+v;
 return a;
}
export async function compareRealLyricLine(source,translation,{analyzer,convert,limit=3}){
 const out=emptyShadow(),tokens=analyzer.analyze(source);
 const lexical=tokens.filter(t=>/^(NNG|VV|VA|MAG)$/.test(t.pos)&&/^[가-힣]+$/u.test(t.text));
 const context=translation?convert(translation):'';
 for(const token of lexical){
  if(out.attempted>=limit)break;
  const lemma=/^(VV|VA)$/.test(token.pos)?token.text+'다':token.text,key=keyForLemma(lemma);
  if(!key)continue;
  out.attempted++;
  try{
   const tr=(await dictionaryShard(key))?.[lemma];
   if(!Array.isArray(tr))continue;
   const labels=new Set(tr.flatMap(g=>Array.isArray(g)?g.flatMap(row=>Array.isArray(row)&&typeof row[0]==='string'?senseOptions(row[0]).map(convert):[]):[]));
   if(labels.size<2)continue;
   const core=(await dictionaryShard(key,{baseUrl:DICTIONARY_BASE.replace('/tr/zh/','/core/')}))?.[lemma];
   if(!Array.isArray(core)||tr.length!==core.length||!core.every((e,i)=>Array.isArray(e.s)&&Array.isArray(tr[i])&&e.s.length===tr[i].length)){out.unavailable++;continue;}
   const baseline=dictionaryGloss(tr,convert,context);
   if(!baseline){out.unavailable++;continue;}
   const next=rankOccurrenceSenses(tr,core,lemma,source,convert,context,baseline,phraseEvidence,senseOptions,{tokens,pos:token.pos,targetStart:token.start});
   out.evaluated++;if(!context)out.missingContext++;
   if(next.gloss!==baseline)out.changed++;
   out.reasons[next.reason]=(out.reasons[next.reason]||0)+1;
  }catch{out.unavailable++;}
 }
 return out;
}
