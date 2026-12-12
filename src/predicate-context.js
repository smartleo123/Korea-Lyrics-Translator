// Keep spans in analyzer code points. A line break can join one marked
// argument to the following predicate, never two independent sentences.
export function argumentFrame(lemma,pos,line,sources,morphologies,joinLines=false){
 if(!['VV','VA'].includes(pos)||!lemma?.endsWith('다'))return null;
 const tokens=morphologies[line]||[],root=lemma.slice(0,-1);
 const target=tokens.findIndex(t=>t.pos===pos&&t.text===root);
 if(target<0||tokens.filter(t=>t.text===root).length!==1)return null;
 const start=tokens[target].start;
 if(!Number.isInteger(start))return null;
 const preceding=[...sources[line]].slice(0,start).join('');
 let end=target;
 if(end>1&&tokens[end-1]?.pos==='MAG')end--;
 const continued=end===0;
 if(continued&&(!joinLines||!line||preceding.trim()))return null;
 const args=continued?morphologies[line-1]||[]:tokens.slice(0,end);
 const marker=args.at(-1),noun=args.at(-2);
 if(!/^JK[OSB]$/.test(marker?.pos)||noun?.pos!=='NNG'||!Number.isInteger(noun.end)||noun.end!==marker.start)return null;
 const prefix=continued?sources[line-1]:preceding;
 const surface=noun.text+marker.text;
 const tail=continued?'':tokens[target-1]?.pos==='MAG'?tokens[target-1].text:'';
 const words=prefix.trimEnd().split(/[ \t]+/u);
 if(tail&&words.pop()!==tail)return null;
 if(words.at(-1)!==surface||!/^[가-힣]+$/u.test(surface))return null;
 // Limit the preceding context to three words after the last punctuation.
 const phrase=words.slice(-3).join(' ').split(/[^가-힣 \t]/u).at(-1).trim();
 return {anchor:noun.text,surface,phrase,continued};
}

// The noun and case must be followed by the dictionary stem in the
// same example. No label tables and no matching across punctuation.
export function attestedFrame(senses,frame,root){
 if(!frame)return null;
 const candidates=senses.filter(s=>s.examples.some(text=>{
  const parts=text.split(/\s+/u);
  return parts.some((word,i)=>word===frame.surface&&parts[i+1]?.startsWith(root));
 }));
 return candidates.length===1?candidates[0]:null;
}
