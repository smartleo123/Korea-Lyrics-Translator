// Shared normalized token contract: Kiwi WASM offsets are UTF-16 indices.
export const MODEL_FILES=["combiningRule.txt","default.dict","extract.mdl","multi.dict","sj.morph","typo.dict","nounchr.mdl","cong.mdl","dialect.dict"];
export function normalizeKiwiTokens(source,raw){
 const offsets=new Map([[0,0]]);let u=0,c=0;
 for(const ch of source){u+=ch.length;offsets.set(u,++c);}
 return raw.flatMap(t=>{
  const start=offsets.get(t.position),end=offsets.get(t.position+t.length);
  if(start===undefined||end===undefined||end<=start)return [];
  return [{text:t.str,pos:t.tag.replace(/-I$/,""),start,end}];
 });
}
export function scoreMorphology(cases,analyze){
 const rows=cases.map(item=>{
  try{const tokens=analyze(item.source);return {...item,pass:tokens.some(t=>t.text===item.form&&t.pos===item.pos),tokens};}
  catch(error){return {...item,pass:false,error:String(error)};}
 });
 return {total:rows.length,passed:rows.filter(x=>x.pass).length,rows};
}

// Keep the original analysis outside the disputed span. A near-tie can
// recover a whole clause swallowed by a title, or an unpunctuated possessive.
export function analyzeKiwiLine(kiwi,source){
 const first=normalizeKiwiTokens(source,kiwi.tokenize(source));
 const disputed=t=>(t.pos==='NNP'&&/^[가-힣]+(?: [가-힣]+){2,}$/u.test(t.text))||
  (t.pos==='IC'&&t.text==='네');
 if(!first.some(disputed)||!kiwi.analyzeTopN)return first;
 const chars=[...source];
 let ranked;
 try{ranked=kiwi.analyzeTopN(source,3);}catch{return first;}
 const alternatives=ranked.slice(1).filter(r=>ranked[0].score-r.score<=1)
  .map(r=>normalizeKiwiTokens(source,r.tokens));
 return first.flatMap((t,i)=>{
  if(!disputed(t)||chars.slice(t.start,t.end).join('')!==t.text)return [t];
  const next=first[i+1];
  if(t.pos==='IC'&&(next?.pos!=='NNG'||!/^\s+$/u.test(chars.slice(t.end,next.start).join(''))))return [t];
  if(t.pos==='NNP'&&/["'“‘《〈「『【(\[]/u.test(chars[t.start-1]||''))return [t];
  for(const alt of alternatives){
   const span=alt.filter(a=>a.start<t.end&&a.end>t.start);
   if(span[0]?.start!==t.start||span.at(-1)?.end!==t.end||
      span.some(a=>a.start<t.start||a.end>t.end))continue;
   if(t.pos==='IC'){
    if(span.length===2&&span[0].pos==='NP'&&span[0].text==='너'&&span[1].pos==='JKG')return span;
   }else if(span.at(-1).pos==='NNG'&&span.at(-2)?.pos==='ETM'&&
     span.some(a=>a.pos==='VV'||a.pos==='VA')&&!span.some(a=>a.pos==='NNP'))return span;
  }
  return [t];
 });
}
