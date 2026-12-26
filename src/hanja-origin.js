import {displayAnnotation,readableGloss} from './contextual-meaning.js';

export function decodeOrigins(data,revision){
 if(data?.version!==1||data.revision!==revision||!data.nouns||!data.predicates||!data.extra||
    !data.collisions||!data.context||!data.modifiers)throw Error('詞源索引版本不符');
 return data;
}

// Resolve by the Korean entry, never by reversing a Chinese translation.
function cueEntry(rows,tokens,word,db){
 // Do not transfer evidence between two instances of the same homograph.
 if(tokens.filter(t=>t.text===word).length!==1)return null;
 const votes=new Set();
 for(const [code] of rows){
  const cues=db.context[code];
  if(!cues)continue;
  for(const t of tokens){
   if(!/^(NNG|NNP|VV|VA|XR|MAG)$/.test(t.pos)||t.text===word)continue;
   const keys=t.text.length>=2?[t.text.slice(0,2)]:
    /^V[VA]$/.test(t.pos)?['다','어','아','고','는','지'].map(e=>t.text+e):[];
   // Cues are packed pairs, not overlapping bigrams.
   if(keys.some(key=>{
    let i=cues.indexOf(key);
    while(i>=0&&i%2)i=cues.indexOf(key,i+1);
    return i>=0;
   })){votes.add(code);break;}
  }
 }
 return votes.size===1?[...votes][0]:null;
}
function resolve(word,part,db,legacy,pos,tokens){
 const rows=db.nouns[word];
 if(rows){
  const values=new Set(rows.map(row=>row[1]));
  if(values.size===1){
   const spelling=rows[0][1];
   if(!spelling){
    const pair=db.unaligned?.[word],entries=legacy.get(word);
    if(pair&&entries?.length===1&&entries[0].normalize('NFC')===pair)return {spelling:pair,source:'both'};
    return null;
   }
   if(pos==='NNP'&&(word.length<2||db.collisions[word]))return null;
   const competitors=db.collisions[word];
   if(!competitors)return {spelling,source:'noun'};
   if(cueEntry(rows,tokens,word,db))return {spelling,source:'cue'};
   // Outside the learner dictionary the same Hangul has rival readings.
   // A rare isolated entry needs positive context, even if two lists agree.
   if(db.common?.[word]&&rows.some(r=>r[2]))return {spelling,source:'graded'};
   if(db.common?.[word]&&competitors===2&&legacy.get(word)?.includes(spelling))
    return {spelling,source:'competing'};
   return {candidate:spelling};
  }
  const cue=cueEntry(rows,tokens,word,db);
  const e=part.dictionaryEvidence;
  if(e?.lemma===word){
   const semantic=part.semantic;
   const sense=semantic?e.senses?.find(s=>s.id===semantic.id):
    e.preference?.strong||e.preference?.reason==='example'?e.preference.sense:null;
   // A literal translation may select a documented sense ID. It must
   // never supply the spelling itself or overturn stronger Korean evidence.
   // A refined translation can be a synonym absent from the raw labels.
   // Respect the explicit rejection of a homograph on subtitle reranking.
   if(!semantic&&e.hanja&&part.type==='ambiguous'&&part.gloss!==e.hanja&&e.context)return null;
   if(!semantic&&part.gloss?.length>=2&&e.context?.includes(part.gloss)){
    const ids=new Set(e.senses?.filter(s=>s.pos==='명사'&&s.labels.includes(part.gloss)).map(s=>s.entryId));
    const aligned=rows.find(r=>ids.has(r[0]));
    if(ids.size===1&&aligned){
     if((cue&&cue!==aligned[0])||(sense&&sense.entryId!==aligned[0]))return null;
     return {spelling:aligned[1],source:'sense',entry:aligned[0]};
    }
    return null;
   }
   const row=rows.find(r=>r[0]===sense?.entryId);
   if(row){
    // Grade is a vocabulary prior, not sufficient evidence to turn a
    // competing Korean reading into a red spelling.
    if(semantic?.reason==='grade'&&row[1]&&cue!==row[0])return null;
    if(!semantic&&!e.preference?.strong&&cue&&cue!==row[0])return null;
    return {spelling:row[1],source:'sense',entry:semantic?null:row[0]};
   }
  }
  if(cue){
   const row=rows.find(r=>r[0]===cue);
   return {spelling:row[1],source:'context',entry:cue};
  }
  // A level prior alone cannot choose between native and Hanja senses.
  const common=rows.filter(r=>r[2]>0&&r[2]<=3);
  // A frequency prior must not rewrite an already selected word meaning.
  const different=e?.lemma===word&&e.senses?.some(s=>s.pos==='명사'&&s.entryId!==common[0]?.[0]&&
    s.labels?.includes(part.gloss));
  if(!different&&!part.semantic&&common.length===1&&word.length>=2&&!values.has('')&&rows.filter(r=>r[2]).length===1)
   return {spelling:common[0][1],source:'grade',entry:common[0][0]};
  return null;
 }
 if(word.length<2)return null;
 const old=legacy.get(word)||[],extra=db.extra[word];
 if(old.length===1){
  const spelling=old[0].normalize('NFC');
  if(db.collisions[word])return {candidate:spelling};
  if(spelling.length===word.length&&/^[㐀-鿿]+$/u.test(spelling))
   return {spelling,source:extra===spelling?'both':'legacy'};
 }
 if(extra&&!old.length&&pos!=='NNP')return {spelling:extra,source:'extra'};
 return null;
}

// Offsets are Unicode code points throughout. Preserve every edit boundary:
// for a compound split by Kiwi each fragment gets its own aligned substring.
export function annotateOrigins(parts,tokens,db,legacy){
 let offset=0;
 const starts=new Map();
 const chars=[];
 for(const [i,p] of parts.entries()){
  delete p.origin;
  if(!db)continue;
  starts.set(offset,i);
  for(const ch of p.text)chars.push(ch);
  offset=chars.length;
  if(p.type==='hanja'&&p.source!=='custom')p.origin={spelling:''};
 }
 if(!db)return;
 for(let i=0;i<tokens.length;i++){
  const first=tokens[i],start=first.start,index=starts.get(start);
  // Do not invent a headword boundary inside an unknown compound.
  if(start&&/[가-힣]/u.test(chars[start-1]))continue;
  if(index==null||!/^(NNG|NNP|XR|XPN|VV|VA|MM|NR|NNB|MAG|IC)$/.test(first.pos))continue;
  const part=parts[index];
  if(part.origin?.spelling||part.source==='custom'||part.type==='plain')continue;
  let end=first.end,j=i;
  const predicate=/^V/.test(first.pos);
  if(!predicate){
   while(tokens[j+1]?.start===end&&/^(?:NNG|NNP|XR|XSN|NNB|NR|XPN)$/.test(tokens[j+1].pos)&&
         tokens[j+1].text!=='들'&&tokens[j+1].end-start<=8)end=tokens[++j].end;
  }
  let word=chars.slice(start,end).join(''),lemma='';
  if(predicate){
   if(!/[하되]$/.test(first.text))continue;
   lemma=first.text+'다';
   word=first.text.slice(0,-1);
   end=start+word.length;
  }else if(tokens[j+1]?.start===end&&/^XS[VA]$/.test(tokens[j+1].pos)){
   lemma=word+tokens[j+1].text+'다';
  }
  if(!/^[가-힣]+$/.test(word)||chars.slice(start,end).join('')!==word)continue;
  let choice;
  if(/^(?:MM|NR|NNB|IC|MAG)$/.test(first.pos)&&(j===i||!tokens.slice(i,j+1).some(t=>t.pos==='NNG'))){
   const spelling=db.modifiers[first.pos+first.text];
   if(!spelling)continue;
   choice={spelling,source:'modifier'};
   word=word.slice(0,spelling.length);
   end=start+word.length;
  }else if(lemma&&Object.hasOwn(db.predicates,lemma)){
   const tag=predicate?first.pos:tokens[j+1].pos==='XSA'?'VA':'VV';
   const spelling=db.predicates[tag+lemma]||db.predicates[lemma];
   if(spelling)choice={spelling,source:'predicate'};
  }else if(!predicate)choice=resolve(word,part,db,legacy,first.pos,tokens);
  if(choice?.candidate){
   part.origin={spelling:'',word,candidate:choice.candidate};
   continue;
  }
  if(choice?.entry&&!choice.spelling&&part.dictionaryEvidence?.lemma===word){
   part.origin={...choice,word};
   continue;
  }
  if(!choice||choice.spelling.length!==word.length)continue;
  let at=start;
  const updates=[];
  for(let k=index;k<parts.length&&at<end;k++){
   const p=parts[k];
   if(p.source==='custom'||p.type==='plain'||p.origin?.spelling||!/^[가-힣]+$/.test(p.text))break;
   const spelling=choice.spelling.slice(at-start,at-start+p.text.length);
   updates.push([p,{spelling,word,full:choice.spelling,source:choice.source,entry:choice.entry,continuation:k!==index}]);
   at+=p.text.length;
  }
  if(at>=end)for(const [p,value] of updates)p.origin=value;
 }
}

export function displayKind(p){
 if(p.origin)return p.origin.spelling?'hanja':'ambiguous';
 return p.type==='hanja'&&p.semantic&&p.semantic.gloss!==p.gloss?'ambiguous':p.type;
}
export function presentation(p){
 const kind=displayKind(p);
 const spelling=p.origin?.spelling||'';
 let gloss=displayAnnotation(p);
 if(p.origin&&p.type==='hanja'&&!p.semantic&&!p.idiom?.show){
  const evidence=p.dictionaryEvidence;
  if(!p.translationSource||p.contextGloss||p.gloss===evidence?.hanja)
   gloss=readableGloss(p.contextGloss);
  if(!gloss&&!spelling){
   const labels=[...new Set((evidence?.senses||[]).filter(s=>s.pos==='명사').map(s=>s.labels[0]))];
   if(labels.length&&labels.length<=2)gloss=labels.join('／');
  }
 }
 if(p.origin&&!p.idiom?.show){
  const o=p.origin;
  if(o.entry&&p.dictionaryEvidence?.lemma===o.word){
   const labels=p.dictionaryEvidence.senses?.filter(s=>s.entryId===o.entry).flatMap(s=>s.labels)||[];
   if(!labels.includes(gloss))gloss=labels[0]||'';
  }
  if(spelling&&o.full!==spelling)gloss='';
 }
 if(spelling)gloss=gloss.split(' · ').filter(label=>label.normalize('NFC')!==spelling).join(' · ');
 const annotation=gloss||spelling;
 const suffix=gloss&&spelling?'〔'+spelling+'〕':'';
 const length=spelling?spelling.length:p.text.length;
 return {kind,annotation,suffix,head:p.text.slice(0,length),tail:p.text.slice(length)};
}

export function originDescription(p){
 const o=p.origin;
 if(o?.candidate)return '同音詞待確認，'+o.word+' 的可能寫法為 '+o.candidate;
 if(!o?.spelling)return '';
 const label={
  predicate:'韓國語基礎詞典用言詞根',modifier:'韓國語基礎詞典詞性核對',
  sense:'韓國語基礎詞典選義',context:'韓文搭配推定',cue:'韓文搭配推定',
  grade:'常用義推定',graded:'常用詞推定',competing:'多詞典推定',
  legacy:'HanjaHanja',extra:'libhangul',both:'HanjaHanja 與 libhangul',
  noun:'韓國語基礎詞典原語'
 }[o.source];
 return '詞源 '+o.word+' → '+o.full+'（'+label+'）';
}
