import data from './idioms.json' with {type:'json'};

const byPredicate=new Map();
for(const [phrase,gloss] of Object.entries(data.phrases)){
 const words=phrase.split(' ');
 const lemma=words.pop();
 if(!byPredicate.has(lemma))byPredicate.set(lemma,new Map());
 byPredicate.get(lemma).set(words.join(' '),{phrase,gloss});
}

// Keep literal glosses and edit offsets. Recompute on every subtitle edit.
// Only use an exact adjacent prefix at a word boundary, never across punctuation.
export function annotateIdioms(parts,context,score,previous=[]){
 const recent=[];
 const first=previous.length?parts.findIndex(p=>String(p.text||'').trim()):-1;
 return parts.map((original,index)=>{
  let part=original;
  if(part.idiom){
   part={...part};
   delete part.idiom;
  }
  const predicate=/^(VV|VA)$/.test(part.lexicalPos);
  const candidates=(predicate||part.lexicalPos==='VX')?byPredicate.get(part.lemma):null;
  // A predicate in isolation can be tagged as a noun or split into a
  // different lemma. Only trust an exact, complete word in a long idiom.
  const whole=!/^[\p{L}\p{N}_]/u.test(parts[index+1]?.text||'');
  const exact=whole&&part.type!=='plain'?byPredicate.get(part.text):null;
  const frame=part.dictionaryEvidence?.frame;
  const crossing=first===index&&(candidates||exact)&&!previous.some(p=>p.source==='custom')&&
   !parts.some((p,i)=>i!==index&&((part.lemma&&p.lemma===part.lemma)||p.text===part.text));
  if(crossing){
   // Long idioms can end in an adverb or connective before the break.
   // Require at least two exact prefix words unless morphology agrees.
   const tail=previous.map(p=>p.text).join('').trimEnd().split(/[ \t]+/u).slice(-4);
   for(const word of tail)recent.push(word,' ');
  }
  if((candidates||exact)&&part.source!=='custom'&&
     recent.at(-1)===' '&&/^[가-힣]+$/u.test(part.text)){
   for(let n=4;n>=1;n--){
    if(recent.length<n*2)continue;
    if(crossing&&n===1&&(!frame?.continued||frame.surface!==recent.at(-2)))break;
    if(n===1&&!predicate)break;
    const prefix=recent.slice(-n*2).join('').trim();
    const match=(n>=2&&exact?.get(prefix))||candidates?.get(prefix);
    if(!match)continue;
    const support=score(match.gloss,context),literal=score(part.gloss,context);
    // Short combinations often also have a literal reading. With no
    // corroboration offer these in the tooltip only.
    const show=support>=100||(support>0&&literal<102)||(n>=2&&literal<100);
    part={...part,idiom:{...match,show,continued:Boolean(crossing)}};
    break;
   }
  }
  if(crossing)recent.length=0;
  if(part.source==='custom')recent.length=0;
  else for(const text of String(part.text||'').split(/([ \t]+|[^가-힣 \t]+)/u)){
   if(!text)continue;
   if(/^[ \t]+$/u.test(text)){
    if(recent.length&&recent.at(-1)!==' ')recent.push(' ');
   }else if(/^[가-힣]+$/u.test(text)){
    if(recent.length&&recent.at(-1)!==' ')recent[recent.length-1]+=text;
    else recent.push(text);
   }else recent.length=0;
  }
  if(recent.length>8)recent.splice(0,recent.length-8);
  return part;
 });
}
