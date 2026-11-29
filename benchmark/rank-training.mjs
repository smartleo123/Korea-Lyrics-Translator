import {createHash} from 'node:crypto';
import {FEATURE_NAMES,rankByWeights} from '../src/learned-sense.js';
const digest=s=>createHash('sha256').update(s).digest('hex');
export function splitLemma(lemma){
 const b=parseInt(digest('sense-rank-v1:'+lemma).slice(0,8),16)%100;
 return b<60?'train':b<80?'validation':'test';
}
// Listwise softmax cross entropy: every example has one weakly labelled
// dictionary sense, not an answer string. No access to validation/test here.
export function trainRanker(rows,{epochs=80,rate=.15,l2=.01}={}){
 const w=FEATURE_NAMES.map(()=>0);
 for(let e=0;e<epochs;e++){
  const grad=w.map(()=>0);let n=0;
  for(const r of rows){
   const positive=r.features.find(c=>c.id===r.expectedId);
   if(!positive||r.features.length<2)continue;
   const logits=r.features.map(c=>c.features.reduce((s,x,i)=>s+x*w[i],0));
   const max=Math.max(...logits),exp=logits.map(s=>Math.exp(s-max)),sum=exp.reduce((a,b)=>a+b,0);
   for(let k=0;k<w.length;k++)grad[k]+=r.features.reduce((s,c,i)=>s+c.features[k]*exp[i]/sum,0)-positive.features[k];
   n++;
  }
  if(!n)break;
  for(let k=0;k<w.length;k++)w[k]-=rate*(grad[k]/n+l2*w[k]);
 }
 return w;
}
export function evaluateRanker(rows,weights){
 let passed=0,baseline=0,first=0,covered=0;const perLemma=new Map();
 for(const r of rows){
  const p=rankByWeights(r.features,weights);
  const hit=p?.id===r.expectedId;
  if(p)covered++;
  if(hit)passed++;
  if(r.koreanOnlyPass)baseline++;
  if(r.features[0]?.id===r.expectedId)first++;
  const stats=perLemma.get(r.lemma)||[0,0];stats[0]+=Number(hit);stats[1]++;perLemma.set(r.lemma,stats);
 }
 return {total:rows.length,uniqueLemmas:perLemma.size,covered,passed,baseline,first,macroLemma:perLemma.size?[...perLemma.values()].reduce((s,[a,b])=>s+a/b,0)/perLemma.size:null};
}
