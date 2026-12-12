// The voting API deliberately takes no Chinese source or model predictions.
export const languages=['en','fr','es','ru','ja'];
const canon=text=>String(text||'').normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
function translatedLabels(raw,lang){
 if(lang==='ja'){
  // Retain kanji dictionary spellings, not the kana reading or a lone character.
  return [...canon(raw).matchAll(/【([\p{Script=Han}々]{2,})】/gu)].map(m=>m[1]);
 }
 return canon(raw).split(/[,;；]/u).map(t=>t.trim().replace(/^(?:to |an? |the )/u,''))
  .filter(t=>/^[\p{L}]+(?: [\p{L}]+){0,2}$/u.test(t)&&t.length>=4);
}
export function vote(senses,foreign){
 const votes=[];
 for(const lang of languages){
  const sentence=canon(foreign[lang]);
  if(!sentence)continue;
  const haystack=' '+sentence.replace(/[^\p{L}]+/gu,' ')+' ';
  const matches=senses.filter(s=>translatedLabels(s[lang],lang).some(label=>
   lang==='ja'?sentence.includes(label):haystack.includes(' '+label+' ')));
  if(matches.length===1)votes.push(matches[0].id);
 }
 return votes.length>=2&&new Set(votes).size===1?votes[0]:null;
}

export function classify(senses,id,gloss){
 const owners=senses.filter(s=>s.labels.includes(gloss));
 return !gloss?'missing':owners.length!==1?'unresolved':owners[0].id===id?'hit':'other';
}

export function summarize(rows,modes){
 const counts={};
 for(const mode of modes){
  const tally={hit:0,other:0,missing:0,unresolved:0};
  const groups=new Map();
  for(const r of rows){
   const value=r[mode];
   if(!Object.hasOwn(tally,value))throw Error('Missing prediction for '+mode);
   tally[value]++;
   const g=groups.get(r.lemma)||[0,0];
   g[0]+=Number(value==='hit');g[1]++;
   groups.set(r.lemma,g);
  }
  const mapped=tally.hit+tally.other;
  counts[mode]={...tally,strict:rows.length?tally.hit/rows.length:null,
   mappedOnly:mapped?tally.hit/mapped:null,
   macro:groups.size?[...groups.values()].reduce((sum,[n,d])=>sum+n/d,0)/groups.size:null};
 }
 return {cases:rows.length,lemmas:new Set(rows.map(r=>r.lemma)).size,
  sentences:new Set(rows.map(r=>r.sentence)).size,counts};
}
