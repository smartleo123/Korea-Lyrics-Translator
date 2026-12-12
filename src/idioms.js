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
 return parts.map(part=>{
  if(part.idiom){
   part={...part};
   delete part.idiom;
  }
  const candidates=byPredicate.get(part.lemma);
  const frame=part.dictionaryEvidence?.frame;
  const prefix=candidates&&frame?.continued&&!recent.length&&previous.length&&
     !previous.some(p=>p.source==='custom')&&
     previous.map(p=>p.text).join('').trimEnd().endsWith(frame.phrase);
  if(prefix){
   for(const word of frame.phrase.split(' '))recent.push(word,' ');
  }
  if(candidates&&part.source!=='custom'&&/^(VV|VA)$/.test(part.lexicalPos)&&
     recent.at(-1)===' '&&/^[가-힣]+$/u.test(part.text)){
   for(let n=4;n>=1;n--){
    if(recent.length<n*2)continue;
    const match=candidates.get(recent.slice(-n*2).join('').trim());
    if(!match)continue;
    const support=score(match.gloss,context),literal=score(part.gloss,context);
    // Short combinations often also have a literal reading. With no
    // corroboration offer these in the tooltip only.
    const show=support>=100||(support>0&&literal<102)||(n>=2&&literal<100);
    part={...part,idiom:{...match,show}};
    break;
   }
  }
  if(prefix)recent.length=0;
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
