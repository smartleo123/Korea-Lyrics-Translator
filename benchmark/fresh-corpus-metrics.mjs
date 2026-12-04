import {splitLemma} from './rank-training.mjs';
export function wilson(hits,n,z=1.96){
 if(!n)return null;
 const p=hits/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,r=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/d;
 return [Math.max(0,c-r),Math.min(1,c+r)];
}
export function summarizeFresh(rows){
 const summarize=rs=>{
  const groups=new Map();
  for(const r of rs){const v=groups.get(r.lemma)||[0,0];v[0]+=Number(r.koreanOnlyPass);v[1]++;groups.set(r.lemma,v);}
  const hits=rs.filter(r=>r.koreanOnlyPass).length;
  return {total:rs.length,uniqueLemmas:groups.size,koreanOnlyPassed:hits,rate:rs.length?hits/rs.length:null,macroLemma:groups.size?[...groups.values()].reduce((s,[a,b])=>s+a/b,0)/groups.size:null,wilson95Naive: wilson(hits,rs.length),referenceContextPassed:rs.filter(r=>r.pass).length};
 };
 return {all:summarize(rows),byLemmaPartition:Object.fromEntries(['train','validation','test'].map(k=>[k,summarize(rows.filter(r=>splitLemma(r.lemma)===k))])),metric:'weak-label recovery; reference-derived labels, not human WSD; Wilson interval assumes independent rows and can be too narrow for repeated lemmas'};
}
