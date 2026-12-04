// Experimental Korean-only contextual features. No lemma identity or gold
// reference enters the feature vector. Use the occurrence's source offsets.
import {localizedRoots} from '../src/occurrence-sense.js';
import {buildRankCandidates,FEATURE_NAMES} from '../src/learned-sense.js';
export const LOCAL_FEATURE_NAMES=[...FEATURE_NAMES,'localDistinctDefinition','localDistinctExample','localRootCoverage','exactObjectFrame','localAvailable'];
const lexical=/^[가-힣]+$/u;
const words=s=>String(s||'').match(/[가-힣]+/gu)||[];
const particle=/^[을를이가은는에의도와과]$/u;
const matches=(w,r)=>w===r||(r.length>=2&&w.startsWith(r))||(r.length===1&&w.length===2&&w.startsWith(r)&&particle.test(w[1]));
export function localObject(tokens,target){
 if(!target||!Number.isInteger(target.start)||!Number.isInteger(target.end)||! /^(VV|VA|VX)$/.test(target.pos))return '';
 const ordered=tokens.filter(t=>Number.isInteger(t.start)&&Number.isInteger(t.end)&&t.end<=target.start).slice().sort((a,b)=>a.start-b.start||a.end-b.end);
 for(let i=ordered.length-1;i>=0;i--){
  const t=ordered[i];
  if(/^(VV|VA|VX|SF|SP|EC|EF)$/.test(t.pos))break;
  if(t.pos==='JKO'){
   const noun=ordered[i-1];
   return noun&&noun.end===t.start&&/^(NNG|NNP|NP|NNB)$/.test(noun.pos)&&lexical.test(noun.text)?noun.text:'';
  }
 }
 return '';
}
export function addLocalFeatures(candidates,core,lemma,source,tokens,target){
 const roots=localizedRoots(source,lemma,tokens,target?.start);
 const local=roots||[],object=localObject(tokens,target);
 const entries=candidates.map(c=>{
  const [i,j]=c.id.split(':').map(Number),s=core?.[i]?.s?.[j];
  return {c,s,definition:words(s?.d),examples:words(Array.isArray(s?.ex)?s.ex.join(' '):'')};
 });
 const distinct=(entry,key)=>local.length?local.reduce((sum,r)=>{
  if(!entry[key].some(w=>matches(w,r)))return sum;
  const df=entries.filter(e=>e[key].some(w=>matches(w,r))).length;
  return sum+Math.log(entries.length/Math.max(1,df));
 },0)/(local.length*Math.log(Math.max(2,entries.length))):0;
 return entries.map(e=>{
  const combined=[...e.definition,...e.examples];
  const coverage=local.length?local.filter(r=>combined.some(w=>matches(w,r))).length/local.length:0;
  // Direct object root in dictionary examples, with an explicit object marker
  // or compatible argument pattern; missing objects provide no negative signal.
  const objectMatch=object&&e.examples.some(w=>w===object+'을'||w===object+'를'||(w===object&&/[0-9]\s*(?:을|를)/u.test(e.s?.ptn||'')))?1:0;
  return {...e.c,features:[...e.c.features,distinct(e,'definition'),distinct(e,'examples'),coverage,objectMatch,roots===null?0:1]};
 });
}
export function buildLocalRankCandidates(tr,core,lemma,source,convert,options,tokens,target){
 return addLocalFeatures(buildRankCandidates(tr,core,lemma,source,convert,options),core,lemma,source,tokens,target);
}
