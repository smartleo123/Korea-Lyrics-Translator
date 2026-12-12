// Compare the same occurrences, resampling lemmas as clusters. The interval
// describes variation across this pool, not error in the automatic labels.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
export function paired(before,after,mode){
 assert.ok(after.rows.length>0);
 assert.equal(before.name,after.name);
 assert.equal(before.source,after.source);
 assert.equal(before.dictionary,after.dictionary);
 assert.equal(before.rows.length,after.rows.length);
 const groups=new Map();
 let gains=0,losses=0;
 for(const [i,r] of after.rows.entries()){
  const old=before.rows[i];
  for(const key of ['lemma','sentence','start','id'])assert.equal(old[key],r[key]);
  assert.ok(Object.hasOwn(old,mode)&&Object.hasOwn(r,mode));
  const d=Number(r[mode]==='hit')-Number(old[mode]==='hit');
  gains+=Number(d>0);losses+=Number(d<0);
  const pair=groups.get(r.lemma)||[0,0];
  pair[0]+=d;pair[1]++;
  groups.set(r.lemma,pair);
 }
 let seed=18281;
 const samples=[],clusters=[...groups.values()];
 for(let i=0;i<5000;i++){
  let sum=0,n=0;
  for(let j=0;j<clusters.length;j++){
   seed=(Math.imul(1664525,seed)+1013904223)>>>0;
   const [change,size]=clusters[Math.floor(seed/4294967296*clusters.length)];
   sum+=change;n+=size;
  }
  samples.push(sum/n);
 }
 samples.sort((a,b)=>a-b);
 return {mode,n:after.rows.length,lemmas:groups.size,gains,losses,delta:(gains-losses)/after.rows.length,
  bootstrap95:[samples[125],samples[4874]]};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [a,b]=process.argv.slice(2).map(path=>JSON.parse(readFileSync(path,'utf8')));
 for(const mode of Object.keys(b.all.counts))if(mode!=='first')console.log(paired(a,b,mode));
}
