import {supplementGloss} from './gloss-refinement.js';
import {contextualGloss,resolveHomograph,preferKorean} from './context-ranker.js';
import {senseOptions,phraseEvidence} from './sense-selection.js';
import {validSense} from './korean-sense.js';
// Converted labels are deduplicated by (label, definition), not label alone.
export function collectDictionaryOptions(translation,convert=x=>x){
 const options=[],seen=new Set();
 const visit=value=>{
  if(!Array.isArray(value))return;
  if(value.length>=2&&typeof value[0]==='string'&&typeof value[1]==='string'){
   const label=value[0].trim();
   if(!label||label.length>100||!/[㐀-鿿]/u.test(label))return;
   for(const item of senseOptions(label)){
    if(!validSense(item))continue;
    const l=convert(item).trim(),d=convert(value[1].trim());
    if(!validSense(l)||[...l].length>32||!/[㐀-鿿]/u.test(l))continue;
    const key=JSON.stringify([l,d]);
    if(!seen.has(key)){seen.add(key);options.push({label:l,description:d});}
   }
   return;
  }
  value.forEach(visit);
 };
 try{visit(translation);}catch{return [];}
 return options;
}
export function pickDictionaryOption(options,context='',score=phraseEvidence){
 let winner=options[0]?.label||'',best=0;
 for(const {label,description} of options){
  const primary=score(label,context),secondary=score(description,context);
  const rank=primary>=100?primary+100:Math.max(primary,secondary>=100?45:secondary?5+secondary/10:0);
  if(rank>best){best=rank;winner=label;}
 }
 return winner;
}
export function rankStoredDictionary(part,context=''){
 const evidence=part.dictionaryEvidence;
 if(!evidence||!Array.isArray(evidence.options)||!evidence.options.length)return part;
 // If the context did not change, retain the exact original decision (including
 // any experimental ranker). Edited subtitles use the deterministic baseline.
 if(context===evidence.context)return part;
 if(evidence.hanja)return resolveHomograph(part,evidence,context);
 const normalized=evidence.normalize(context);
 const baseline=pickDictionaryOption(evidence.options,normalized);
 const primary=evidence.senses?contextualGloss(evidence.senses,evidence.lemma,evidence.source,normalized,baseline,evidence.fragment):baseline;
 const prior=bestPriorLabel(evidence.prior,normalized,evidence.normalize);
 const {gloss:picked,provider}=preferKorean(supplementGloss(primary,normalized,evidence),evidence,normalized,prior);
 const gloss=prior&&provider!=='KRDICT-ko'&&!(phraseEvidence(picked,normalized)>=100&&phraseEvidence(picked,normalized)>phraseEvidence(evidence.normalize(prior),normalized))?prior:picked;
 if(!gloss)return part;
 const fromPrior=gloss===prior&&provider!=='KRDICT-ko';
 return {...part,gloss,rawGloss:fromPrior?evidence.prior:undefined,translationSource:fromPrior?evidence.priorSource:provider,dictionaryEvidence:{...evidence,context}};
}

export function rerankDictionaryLines(lines,translations=[]){
 return lines.map((parts,i)=>parts.map(part=>{
  if(part.source==='custom')return part;
  const context=translations[i]?.text||'';
  if(part.derivedEvidence){
   const {options,normalize}=part.derivedEvidence;
   const gloss=pickDictionaryOption(options,normalize(context));
   return part.type==='hanja'?{...part,contextGloss:gloss}:{...part,gloss};
  }
  return part.type==='hanja'&&!part.dictionaryEvidence?.hanja?part:rankStoredDictionary(part,context);
 }));
}

 // A generic prior may contain several attested synonyms. Compare its best
 // individual label, not the concatenated slash-separated string.
export function bestPriorLabel(value,context,convert=x=>x){
 const labels=senseOptions(value).filter(validSense);
 return labels.reduce((best,label)=>phraseEvidence(convert(label),context)>phraseEvidence(convert(best),context)?label:best,labels[0]||"");
}
