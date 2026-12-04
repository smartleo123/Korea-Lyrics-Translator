import {splitLemma} from './rank-training.mjs';
import {wilson} from './fresh-corpus-metrics.mjs';
import {compareCorrection} from './hybrid-rank.mjs';
// Fit listwise softmax weights with per-lemma balancing. Dimension comes from
// candidate schema, not a manually fixed weight vector.
export function train(rows,{epochs=100,rate=.2,l2=.01,balance=true}={}){
 const usable=rows.filter(r=>r.features.length>1&&r.features.some(c=>c.id===r.expectedId));
 if(!usable.length)throw Error('No usable training rows');
 const dim=usable[0].features[0].features.length;
 const w=Array(dim).fill(0),counts=new Map();
 for(const r of usable)counts.set(r.lemma,(counts.get(r.lemma)||0)+1);
 for(let e=0;e<epochs;e++){
  const grad=w.map(()=>0);let n=0;
  for(const r of usable){
   const pos=r.features.find(c=>c.id===r.expectedId);
   const importance=balance?1/counts.get(r.lemma):1;
   const scores=r.features.map(c=>dot(c.features,w)),max=Math.max(...scores),exp=scores.map(s=>Math.exp(s-max)),z=exp.reduce((a,b)=>a+b,0);
   for(let k=0;k<dim;k++)grad[k]+=importance*(r.features.reduce((s,c,i)=>s+c.features[k]*exp[i]/z,0)-pos.features[k]);
   n+=importance;
  }
  for(let k=0;k<dim;k++)w[k]-=rate*(grad[k]/n+l2*w[k]);
 }
 return w;
}
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export function predict(candidates,weights){
 if(!candidates.length||!weights.length||!candidates.every(c=>c.features.length===weights.length&&c.features.every(Number.isFinite)))return null;
 return candidates.reduce((best,c)=>!best||dot(c.features,weights)>dot(best.features,weights)?c:best,null)?.id??null;
}
export function evaluate(rows,weights){
 const perLemma=new Map();let passed=0,first=0,covered=0;
 for(const r of rows){
  const id=predict(r.features,weights),hit=id===r.expectedId;
  if(id!==null)covered++;
  passed+=Number(hit);first+=Number(r.features[0]?.id===r.expectedId);
  const group=perLemma.get(r.lemma)||[0,0];group[0]+=Number(hit);group[1]++;perLemma.set(r.lemma,group);
 }
 return {total:rows.length,covered,passed,first,rate:rows.length?passed/rows.length:null,macroLemma:perLemma.size?[...perLemma.values()].reduce((s,[a,b])=>s+a/b,0)/perLemma.size:null,wilson95Naive:wilson(passed,rows.length)};
}
export function compareModels(legacy,fresh){
 const used=new Set(legacy.map(r=>r.lemma));
 if(fresh.some(r=>used.has(r.lemma)))throw Error('Fresh lemma leakage');
 const splits=Object.fromEntries(['train','validation','test'].map(k=>[k,legacy.filter(r=>splitLemma(r.lemma)===k)]));
 if(splits.train.length<50||splits.validation.length<20||fresh.length<20)throw Error('Insufficient corpus');
 const results={};
 for(const type of ['original','local']){
  const select=rs=>rs.map(r=>({...r,features:type==='local'?r.localFeatures:r.features})).filter(r=>Array.isArray(r.features)&&r.features.length>1&&r.features.some(c=>c.id===r.expectedId));
  const training=select(splits.train),validation=select(splits.validation);
  if(training.length<50||validation.length<20)throw Error('Insufficient candidate features');
  const trials=[.001,.01,.1].flatMap(l2=>[false,true].map(balance=>{
   const weights=train(training,{l2,balance});return {l2,balance,weights,validation:evaluate(validation,weights)};
  })).sort((a,b)=>b.validation.passed-a.validation.passed||b.validation.macroLemma-a.validation.macroLemma||b.l2-a.l2);
  const best=trials[0];
  results[type]={...best,train:evaluate(training,best.weights),legacyTest:evaluate(select(splits.test),best.weights),fresh:evaluate(select(fresh),best.weights)};
 }
 const validFresh=fresh.filter(r=>r.features?.length>1&&r.localFeatures?.length>1&&r.features.some(c=>c.id===r.expectedId)&&r.localFeatures.some(c=>c.id===r.expectedId));
 let improved=0,regressed=0;
 for(const r of validFresh){
  const old=predict(r.features,results.original.weights)===r.expectedId,next=predict(r.localFeatures,results.local.weights)===r.expectedId;
  improved+=Number(!old&&next);regressed+=Number(old&&!next);
 }
 const usable=r=>r.features?.length>1&&r.localFeatures?.length>1&&r.features.some(c=>c.id===r.expectedId)&&r.localFeatures.some(c=>c.id===r.expectedId);
 const hybrid=compareCorrection(splits.validation.filter(usable),splits.test.filter(usable),validFresh,results);
 return {hybrid,metric:'Korean-only weak-label sense-ID comparison; fresh snapshot lemma-disjoint, not human lyric accuracy',enabled:false,results,paired:{total:validFresh.length,improved,regressed},freshExcluded:fresh.length-validFresh.length};
}
