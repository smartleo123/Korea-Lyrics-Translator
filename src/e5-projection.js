import weights from './e5-weights.json' with {type:'json'};
// The frozen ONNX encoder is shared by the original and adapted rankers.
// Apply the learned affine map to the query once per set of competing senses.
export function projectedScorer(weights){
 return q=>{
  const adapted=q.map((v,i)=>v*weights.scale[i]+weights.bias[i]);
  return p=>{
   let cosine=0,projected=0;
   for(let i=0;i<p.length;i++){
    cosine+=q[i]*p[i];
    projected+=adapted[i]*p[i];
   }
   return [cosine,projected];
  };
 };
}

export function validScoreRow(row,size){
 return Array.isArray(row)&&row.length===size&&row.every(pair=>
  Array.isArray(pair)&&pair.length===2&&Number.isFinite(pair[0])&&Math.abs(pair[0])<=1.00001&&Number.isFinite(pair[1]));
}

export const scoreProjection=projectedScorer(weights);
