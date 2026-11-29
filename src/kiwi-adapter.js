// Shared normalized token contract: Kiwi WASM offsets are UTF-16 indices.
export const MODEL_FILES=["combiningRule.txt","contraction.dict","default.dict","extract.mdl","multi.dict","sj.knlm","sj.morph","skipbigram.mdl","typo.dict"];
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
