// Optional A/B comparison at the same target offsets, using the browser graph.
// Only the Korean query and candidate passages enter the encoder.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {e5Candidate,e5Decision,tunedDecision} from '../src/e5-sense.js';
import {createEncoder,scoreTasks,modelDirectory} from '../src/e5-encoder.js';
import {displayAnnotation} from '../src/contextual-meaning.js';
import assert from 'node:assert/strict';
import {scoreProjection,projectedScorer} from '../src/e5-projection.js';

const samples=[];
export function sample(group,part,context,grade,heldOut=false){
 const original=part?displayAnnotation(part):'';
 samples.push({group,original,grade,heldOut,candidate:e5Candidate(part,context)});
}
export async function compare(name){
 const started=performance.now();
 const encode=await createEncoder(file=>new Uint8Array(readFileSync('public/'+modelDirectory+file)));
 const ready=performance.now();
 const tasks=samples.filter(r=>r.candidate).map(r=>r.candidate.task);
 let embeddings=0;
 // Compare alternate heads only on development lemmas, using the same
 // embeddings, protections and fallback rule as the browser.
 const variants=process.argv.includes('--variants');
 if(variants)assert.equal(name,'interior-validation');
 const heads=variants?['project','calibrated','joint'].map(key=>{
  const w=JSON.parse(readFileSync('benchmark/results/'+key+'.json'));
  return {key,score:projectedScorer(w),lexical:w.lexical};
 }):[];
 const ablation=variants?{relaxed:0,project:0,calibrated:0,joint:0}:undefined;
 const scorer=q=>{
  const score=scoreProjection(q),others=heads.map(h=>h.score(q));
  return p=>[score(p),...others.map(fn=>fn(p))];
 };
 const scores=await scoreTasks(tasks,encode,n=>{embeddings=n;},variants?scorer:scoreProjection);
 const groups={};
 let i=0;
 for(const {group,original,grade,candidate,heldOut} of samples){
  const raw=candidate?scores[i++]:null;
  const pairs=variants?raw?.map(p=>p[0]):raw;
  if(variants){
   const count=decision=>Number(grade(decision?.gloss||original));
   const relaxed=pairs?.map(([cos])=>[cos,60*cos]);
   ablation.relaxed+=count(candidate&&tunedDecision(candidate,relaxed,[]));
   for(const [j,h] of heads.entries()){
    const row=raw?.map(p=>p[j+1]);
    ablation[h.key]+=count(candidate&&tunedDecision(candidate,row,h.lexical));
   }
  }
  const previous=candidate?e5Decision(candidate,pairs.map(p=>p[0]))?.gloss||original:original;
  const output=candidate?tunedDecision(candidate,pairs)?.gloss||original:original;
  const before=Number(grade(previous)),after=Number(grade(output));
  for(const key of heldOut?[group,group+'-test']:[group]){
   const row=groups[key]??={total:0,eligible:0,baseline:0,previous:0,e5:0,changed:0,gains:0,losses:0};
   row.total++;
   row.eligible+=Number(!!candidate);
   row.changed+=Number(output!==previous);
   row.baseline+=Number(grade(original));
   row.previous+=before;
   row.e5+=after;
   row.gains+=Number(after>before);
   row.losses+=Number(after<before);
  }
 }
 assert.equal(i,scores.length);
 const report={groups,ablation,embeddings,loadMs:Math.round(ready-started),inferenceMs:Math.round(performance.now()-ready)};
 console.log('E5',JSON.stringify(report));
 mkdirSync('benchmark/results',{recursive:true});
 writeFileSync('benchmark/results/e5-'+name+'.json',JSON.stringify(report,null,2));
 return report;
}
