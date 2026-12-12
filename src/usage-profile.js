// All features are about usage. Never expose a headword ID, translations or
// the position of a candidate in the dictionary to the classifier.
const words=s=>s?.match(/[가-힣]+/gu)||[];
const ending=/(?:으로부터|에게서|에서도|에서는|으로는|에서|에게|으로|까지|부터|처럼|보다|이나|하고|은|는|이|가|을|를|과|와|에|의|도|로|만|랑)$/u;
const stem=w=>w.replace(ending,'')||w;
const role=w=>w.slice(stem(w).length).replace(/^[을를]$/u,'O').replace(/^[이가]$/u,'S').replace(/^[은는]$/u,'T');
const onset=w=>w.normalize('NFD').replace(/[ᆨ-ᇂ]$/u,'');
function profile(text,root,forms){
 const tokens=words(text);
 const out=Array.from({length:17},()=>new Set());
 const indices=tokens.flatMap((w,i)=>w.startsWith(root)||forms.some(f=>w.startsWith(f))?[i]:[]);
 for(const i of indices){
  const w=tokens[i],prev=tokens[i-1],next=tokens[i+1];
  const after=w.slice(root.length);
  out[0].add(after.slice(0,1));
  out[1].add(after.slice(0,2));
  out[2].add(w.slice(-1));
  out[3].add(i===0?'start':i===tokens.length-1?'last':'mid');
  if(prev){
   out[4].add(role(prev));
   out[5].add(prev.slice(-1));
   out[6].add(stem(prev));
   out[7].add(prev.slice(-2));
  }
  if(next){
   out[8].add(onset(next.slice(0,2)));
   out[9].add(next.slice(0,2));
   out[10].add(next.slice(0,1));
   out[11].add(next.slice(0,1)+role(w));
  }
  for(let j=Math.max(0,i-3);j<i;j++){
   const r=role(tokens[j]);
   if(r)out[12].add(r);
  }
  for(let j=Math.max(0,i-2);j<=Math.min(tokens.length-1,i+2);j++){
   if(j===i)continue;
   const t=tokens[j],direction=j<i?'<':'>';
   out[13].add(direction+stem(t));
   out[14].add(direction+onset(stem(t).slice(0,2)));
   out[15].add(direction+t.slice(0,1));
   out[16].add(direction+role(t));
  }
 }
 return out;
}
function compare(query,sample){
 return sample.map((set,i)=>{
  let hits=0;
  for(const item of set)if(query[i].has(item))hits++;
  return Math.min(2,hits);
 });
}
export function usageProfiles(senses,lemma,source){
 const verb=lemma.length>1&&lemma.endsWith('다');
 const root=verb?lemma.slice(0,-1):lemma;
 const forms=verb?[...new Set(senses.flatMap(s=>s.forms||[]).filter(w=>typeof w==='string'&&w.length>=2&&!w.startsWith(root)))]:[];
 const query=profile(source,root,forms);
 return senses.map(s=>{
  const rows=(s.examples||[]).map(text=>compare(query,profile(text,root,forms)));
  const pattern=new Set((s.pattern?.match(/[0-9]+[가-힣]+/gu)||[]).map(role));
  const direct=query[4],nearby=query[12];
  const matching=set=>[...set].some(t=>t&&pattern.has(t));
  return [...query.map((_,i)=>Math.max(0,...rows.map(row=>row[i]))),
   ...query.map((_,i)=>rows.filter(row=>row[i]>0).length),
   +matching(direct),+matching(nearby),+(pattern.has('O')&&nearby.has('O')),
   +(s.pos==='형용사'),+(s.pos==='동사'),+(s.pos==='명사'),+(s.pos==='부사'),
   +(s.definition?.includes('(비유적으로)')||false)];
 });
}
