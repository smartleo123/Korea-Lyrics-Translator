// Compare a conservative correction policy against a fixed Korean-only
// heuristic on identical sense IDs. No Chinese reference enters prediction.
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
export function scoredWinner(candidates,weights){
 if(!Array.isArray(candidates)||candidates.length<2||!weights.length||!candidates.every(c=>c.features.length===weights.length&&c.features.every(Number.isFinite)))return null;
 const sorted=candidates.map(c=>({id:c.id,score:dot(c.features,weights)})).sort((a,b)=>b.score-a.score);
 return {id:sorted[0].id,margin:sorted[0].score-sorted[1].score};
}
export function heuristicId(row){
 // Deterministic first matching dictionary sense, even for shared labels.
 return row.features.find(c=>c.labels.includes(row.koreanOnly))?.id??row.features[0]?.id??null;
}
export function correction(row,models,threshold){
 const base=heuristicId(row);
 if(!Number.isFinite(threshold))return base;
 const a=scoredWinner(row.features,models.original.weights),b=scoredWinner(row.localFeatures,models.local.weights);
 if(!a||!b||a.id!==b.id||Math.min(a.margin,b.margin)<=0||Math.min(a.margin,b.margin)<threshold)return base;
 return a.id;
}
export function evaluateCorrection(rows,models,threshold){
 let baseline=0,passed=0,changed=0,improved=0,regressed=0,ambiguousBaseline=0;
 for(const r of rows){
  const base=heuristicId(r),next=correction(r,models,threshold);
  const old=base===r.expectedId,hit=next===r.expectedId;
  baseline+=Number(old);passed+=Number(hit);changed+=Number(base!==next);
  improved+=Number(!old&&hit);regressed+=Number(old&&!hit);
  ambiguousBaseline+=Number(r.features.filter(c=>c.labels.includes(r.koreanOnly)).length!==1);
 }
 return {total:rows.length,baseline,passed,changed,improved,regressed,ambiguousBaseline};
}
export function compareCorrection(validation,test,fresh,models){
 // Include no-op. Threshold candidates come from validation margins alone.
 const margins=validation.map(r=>{
  const a=scoredWinner(r.features,models.original.weights),b=scoredWinner(r.localFeatures,models.local.weights);
  return a&&b&&a.id===b.id?Math.min(a.margin,b.margin):0;
 }).filter(x=>x>0).sort((a,b)=>a-b);
 const choices=[Infinity,0,...[.25,.5,.75,.9].map(p=>margins[Math.floor(p*(margins.length-1))]).filter(Number.isFinite)];
 const trials=choices.map(threshold=>({threshold,validation:evaluateCorrection(validation,models,threshold)}));
 trials.sort((a,b)=>b.validation.passed-a.validation.passed||a.validation.regressed-b.validation.regressed||b.threshold-a.threshold);
 const best=trials[0];
 return {metric:'same sense-ID baseline and candidate; threshold chosen only on legacy validation',enabled:false,threshold:Number.isFinite(best.threshold)?best.threshold:null,validation:best.validation,legacyTest:evaluateCorrection(test,models,best.threshold),fresh:evaluateCorrection(fresh,models,best.threshold),trials:trials.map(t=>({...t,threshold:Number.isFinite(t.threshold)?t.threshold:null}))};
}
