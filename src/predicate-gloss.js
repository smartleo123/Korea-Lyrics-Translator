// Work on analyzer offsets, including overlapping stem/ending syllables.
// Only collapse a run if every display part belongs to it.
export function predicateGlosses(parts,tokens,chars){
 const starts=new Map();
 let offset=0;
 for(const [i,p] of parts.entries()){
  starts.set(offset,i);
  offset+=[...p.text].length;
 }
 starts.set(offset,parts.length);
 const out=[];
 let cursor=0;
 for(const [index,t] of tokens.entries()){
  const prev=tokens[index-1],next=tokens[index+1];
  const start=starts.get(t.start);
  if(start===undefined||start<cursor||t.end>chars.length)continue;
  const adjacent=prev&&prev.end<=t.start&&chars.slice(prev.end,t.start).join('').trim()==='';
  const afterJi=adjacent&&prev.pos==='EC'&&prev.text==='지';
  let lemma,gloss,derived=false,last=index;
  if(t.pos==='VX'&&t.text==='싶'&&adjacent&&prev.pos==='EC'&&prev.text==='고'){
   lemma='싶다';gloss='想要';
  }else if(t.pos==='VX'&&t.text==='말'&&afterJi){
   lemma='말다';gloss='不要';
  }else if(t.pos==='VX'&&t.text==='않'&&afterJi){
   lemma='않다';gloss='不';
  }else if(afterJi&&t.pos==='MAG'&&t.text==='못'&&next?.text==='하'&&
           /^(VV|VX)$/.test(next.pos)&&next.start===t.end){
   lemma='못하다';gloss='不能';last++;
  }else if(t.text==='하'&&/^(XSV|XSA)$/.test(t.pos)&&prev?.end===t.start&&
           /^(NNG|XR)$/.test(prev.pos)&&start>0&&parts[start-1].text===prev.text&&
           (['hanja','ambiguous'].includes(parts[start-1].type)||parts[start-1].source==='custom')){
   derived=true;
  }else continue;
  let end=tokens[last].end;
  while(tokens[last+1]?.start<=end&&/^E/.test(tokens[last+1].pos)){
   end=Math.max(end,tokens[++last].end);
  }
  const stop=starts.get(end);
  if(stop===undefined||stop<=start||tokens[last+1]?.start<end)continue;
  const text=chars.slice(t.start,end).join('');
  if(!/^[가-힣]+$/u.test(text)||parts.slice(start,stop).some(p=>p.source==='custom'))continue;
  out.push(...parts.slice(cursor,start));
  if(derived){
   const root=out.at(-1);
   if(root.source!=='custom'){
    out[out.length-1]={...root,nominalRoot:prev.pos==='NNG'?prev.text:undefined,derivedLemma:prev.text+'하다',lexicalPos:t.pos==='XSA'?'VA':'VV'};
   }
   out.push({text,type:'native',source:'grammar',derivedEnding:true,gloss:''});
  }else{
   out.push({text,type:'native',source:'grammar-evidence',translationSource:'grammar-evidence',lexicalPos:t.pos==='VX'?'VX':'VV',lemma,gloss});
  }
  cursor=stop;
 }
 return out.concat(parts.slice(cursor));
}
