import {phraseEvidence,senseOptions} from '../src/sense-selection.js';
import {validSense} from '../src/korean-sense.js';

// Research only. Neighbor matches count only for a unique dictionary sense.
// Restrict matching to lexical roots; never splice two lines into a word.
export function rankStanza({core,tr,convert,lemma,lines,at,analyze,context,baseline}){
 if(core.length!==tr.length||core.some((e,i)=>e.s.length!==tr[i]?.length))return baseline;
 const senses=core.flatMap((entry,i)=>entry.s.map((sense,j)=>({
  labels:senseOptions(tr[i][j]?.[0]).map(convert).filter(validSense),
  words:[sense.d,...(sense.ex||[])].flatMap(s=>s?.match(/[가-힣]+/gu)||[])
 }))).filter(s=>s.labels.length);
 if(senses.some(s=>s.labels.some(label=>phraseEvidence(label,context))))return baseline;
 const neighbors=[lines[at-1],lines[at+1]].filter(Boolean);
 if(!neighbors.length||neighbors.some(line=>line.includes(lemma)))return baseline;
 const roots=new Set(neighbors.flatMap(line=>analyze(line))
  .filter(t=>/^(NNG|NNP|VV|VA|MAG)$/.test(t.pos)&&t.text.length>=2).map(t=>t.text));
 const supported=new Set();
 for(const root of roots){
  const hits=senses.filter(s=>s.words.some(word=>word.startsWith(root)));
  if(hits.length===1)supported.add(hits[0]);
 }
 if(supported.size!==1)return baseline;
 const [winner]=supported;
 return winner.labels.includes(baseline)?baseline:winner.labels[0];
}
