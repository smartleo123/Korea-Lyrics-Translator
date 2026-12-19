import {dictionaryShard,DICTIONARY_BASE,keyForLemma,getDictionaryConverter} from './krdict.js';
import {senseOptions} from './sense-selection.js';

export function matchingSense(core,translations,gloss,convert){
 if(!Array.isArray(core)||!Array.isArray(translations)||core.length!==translations.length)return null;
 const matches=[];
 for(const [group,entry] of core.entries()){
  const labels=translations[group];
  if(!Array.isArray(entry.s)||!Array.isArray(labels)||entry.s.length!==labels.length)return null;
  for(const [i,row] of labels.entries()){
   if(!Array.isArray(row)||!senseOptions(row[0]).some(label=>convert(label)===gloss))continue;
   matches.push({id:entry.i+'-'+(i+1),pos:entry.p,example:entry.s[i]?.ex?.find(x=>typeof x==='string')});
  }
 }
 return matches.length===1?matches[0]:null;
}

export async function dictionaryDetail(part){
 if(part.semantic){
  const sense=part.dictionaryEvidence?.senses?.find(s=>s.id===part.semantic.id);
  return sense?{id:sense.id,pos:sense.pos,example:sense.examples?.[0]}:null;
 }
 if(!['KRDICT','KRDICT-ko','KRDICT-inflection'].includes(part.translationSource))return null;
 const lemma=part.lemma||part.text,key=keyForLemma(lemma);
 if(!key)return null;
 const [core,translations,convert]=await Promise.all([
  dictionaryShard(key,{baseUrl:DICTIONARY_BASE.replace('/tr/zh/','/core/')}),
  dictionaryShard(key),getDictionaryConverter()
 ]);
 return matchingSense(core?.[lemma],translations?.[lemma],part.contextGloss||part.gloss,convert);
}
