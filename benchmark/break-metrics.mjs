import assert from 'node:assert/strict';
import {runPanel} from './panel-runner.mjs';
import {classify} from './independent-metrics.mjs';
import {displayAnnotation} from '../src/contextual-meaning.js';

// Keep recovery independent of the input ordering. The default per-song
// shard cap would otherwise favor a different set of words when shuffled.
export async function evaluateBreaks(cases,fetcher){
 const blank={source:'',tokens:[]},result={};
 for(const mode of ['isolated','connected','shuffled','blank']){
  const lines=[];
  for(const [i,c] of cases.entries()){
   lines.push(mode==='shuffled'?cases[(i+Math.floor(cases.length/2))%cases.length].before:c.before);
   if(mode==='blank')lines.push(blank);
   lines.push(c.after,blank);
  }
  const output=await runPanel(lines,lines.map(()=>({text:''})),{joinLines:mode!=='isolated',fetcher,maxShards:Infinity});
  const stats={hits:0,gains:0,losses:0,changed:0,linked:0};
  for(const [i,line] of output.entries())assert.equal(line.map(p=>p.text).join(''),lines[i].source);
  for(const [i,c] of cases.entries()){
   const part=output[(i+1)*(mode==='blank'?4:3)-2][0];
   const label=part?displayAnnotation(part):'';
   const hit=classify(c.senses,c.id,label)==='hit';
   if(mode==='isolated'){c.base=label;c.hit=hit;}
   stats.hits+=Number(hit);
   stats.linked+=Number(Boolean(part?.dictionaryEvidence?.frame?.continued));
   stats.gains+=Number(hit&&!c.hit);
   stats.losses+=Number(!hit&&c.hit);
   stats.changed+=Number(label!==c.base);
  }
  result[mode]=stats;
 }
 assert.equal(result.blank.changed,0);
 return result;
}
