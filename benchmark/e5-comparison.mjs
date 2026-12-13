// Optional A/B comparison at the same target offsets, using the browser graph.
// Only the Korean query and candidate passages enter the encoder.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {e5Candidate,e5Decision} from '../src/e5-sense.js';
import {createEncoder,scoreTasks,modelDirectory} from '../src/e5-encoder.js';
import {displayAnnotation} from '../src/contextual-meaning.js';
import assert from 'node:assert/strict';

const samples=[];
export function sample(group,part,context,grade){
 const original=part?displayAnnotation(part):'';
 samples.push({group,original,grade,candidate:e5Candidate(part,context)});
}
export async function compare(name){
 const started=performance.now();
 const encode=await createEncoder(file=>new Uint8Array(readFileSync('public/'+modelDirectory+file)));
 const ready=performance.now();
 const tasks=samples.filter(r=>r.candidate).map(r=>r.candidate.task);
 let embeddings=0;
 const scores=await scoreTasks(tasks,encode,n=>{embeddings=n;});
 const groups={};
 let i=0;
 for(const {group,original,grade,candidate} of samples){
  const row=groups[group]??={total:0,eligible:0,baseline:0,e5:0,changed:0,gains:0,losses:0};
  const choice=candidate?e5Decision(candidate,scores[i++]):null;
  const output=choice?.gloss||original;
  const before=Number(grade(original)),after=Number(grade(output));
  row.total++;
  row.eligible+=Number(!!candidate);
  row.changed+=Number(output!==original);
  row.baseline+=before;
  row.e5+=after;
  row.gains+=Number(after>before);
  row.losses+=Number(after<before);
 }
 assert.equal(i,scores.length);
 const report={groups,embeddings,loadMs:Math.round(ready-started),inferenceMs:Math.round(performance.now()-ready)};
 console.log('E5',JSON.stringify(report));
 mkdirSync('benchmark/results',{recursive:true});
 writeFileSync('benchmark/results/e5-'+name+'.json',JSON.stringify(report,null,2));
 return report;
}
