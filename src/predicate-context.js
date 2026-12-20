// Keep spans in analyzer code points. A line break can join one marked
// argument to the following predicate, never two independent sentences.
export function argumentFrame(lemma,pos,line,sources,morphologies,joinLines=false,offset){
 if(!['VV','VA'].includes(pos)||!lemma?.endsWith('다'))return null;
 const tokens=morphologies[line]||[],root=lemma.slice(0,-1);
 const target=tokens.findIndex(t=>t.pos===pos&&t.text===root&&(offset===undefined||t.start===offset));
 if(target<0||(offset===undefined&&tokens.filter(t=>t.text===root).length!==1))return null;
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

// Compare the *same occurrence* with a dictionary example. Korean past
// tense can share a syllable with the final vowel (가 → 갔, 흘러 → 흘렀).
// Normalize only this final ㅆ, never arbitrary consonants or whole words.
function predicatePrefix(word,form){
 if(!form||!word)return false;
 const prefix=word.slice(0,form.length);
 // A single syllable alone can also begin an unrelated compound.
 // Require a boundary or an inflectional ending for such short matches.
 if(form.length===1&&!/^(?:$|[^가-힣]|[다니고는어아았었으게며면자네데더던겠습세라려지])/u.test(word.slice(1)))return false;
 if(prefix===form)return true;
 const last=prefix.at(-1)?.charCodeAt(0);
 return prefix.length===form.length&&(last-0xac00)%28===20&&
  prefix.slice(0,-1)+String.fromCharCode(last-20)===form;
}

export function specificPredicate(e,senses,current){
 if(!['VV','VA'].includes(e.pos)||e.fragment||e.frame?.continued||!e.lemma?.endsWith('다'))return null;
 const root=e.lemma.slice(0,-1);
 const matches=senses.filter(s=>s.labels.includes(current));
 const preference=e.preference;
 let winner;
 if(e.frame?.surface){
  const hits=senses.filter(s=>s.examples?.some(text=>{
   const words=text.split(/\s+/u);
   return words.some((w,i)=>w===e.frame.surface&&[root,...(s.forms||[])].some(f=>predicatePrefix(words[i+1],f)));
  }));
  if(hits.length===1)winner=hits[0];
 }
 if(winner&&preference?.strong&&preference.sense!==winner)return null;
 // A shared translation can hide a confident decision. Only refine it
 // within the selected sense. Do not infer an alternative from grade alone.
 if(!winner&&matches.length>1&&matches.includes(preference?.sense)&&
    (preference.strong||preference.margin>=1))winner=preference.sense;
 if(!winner||(matches.length===1&&matches[0]===winner))return null;
 const label=winner.labels.find(l=>/^[㐀-鿿]{1,10}$/u.test(l)&&!senses.some(s=>s!==winner&&s.labels.includes(l)));
 return label&&label!==current?{sense:winner,label}:null;
}
