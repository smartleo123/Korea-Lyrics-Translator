import {specificPredicate} from './predicate-context.js';
import {vectorDecision,synonymDecision} from './semantic-model.js';
import {topicTerms} from './topic-terms.js';
import {exampleDecision,usageDecision} from './example-features.js';
import {posMap} from './korean-sense.js';

const figurative=s=>s.definition?.includes('(비유적으로)')||/^[(（]喻義[)）]/u.test(s.description);
function terms(text,topics){
 const result=topicTerms(text,word=>Object.hasOwn(topics,word));
 result.delete('비유');
 return result;
}

// One posting per line and term. Repeating a chorus cannot manufacture
// additional independent cues. Never feed predicted glosses back as evidence.
function indexStanzas(lines,topics,joinLines){
 let index=null;
 return lines.map((parts,i)=>{
  const text=parts.map(p=>p.text).join('').trim();
  if(!/[가-힣]/u.test(text)||/^(?:\[.*\]|【.*】|<.*>|#.*)$/u.test(text)){
   index=null;
   return null;
  }
  if(!joinLines||!index)index=new Map();
  const words=terms(text,topics);
  for(const p of parts){
   const noun=p.nominalRoot||(p.lexicalPos==='NNG'?p.lemma:null);
   if(noun&&topics[noun])words.add(noun);
  }
  for(const token of words){
   if(!index.has(token))index.set(token,[]);
   index.get(token).push(i);
  }
  return index;
 });
}

function nearest(rows,line){
 let lo=0,hi=rows.length;
 while(lo<hi){
  const mid=(lo+hi)>>>1;
  if(rows[mid]<line)lo=mid+1;
  else hi=mid;
 }
 if(lo===0||lo===rows.length)return rows[lo]??rows[lo-1];
 return line-rows[lo-1]<=rows[lo]-line?rows[lo-1]:rows[lo];
}

function rank(senses,lemma,topics,index,line){
 const owners=new Map();
 const profiles=senses.map(s=>{
  const profile=new Map();
  const collect=(text,weight)=>{
   for(const word of terms(text,topics)){
    if(word===lemma||profile.has(word))continue;
    profile.set(word,weight);
    owners.set(word,(owners.get(word)||0)+1);
   }
  };
  collect(s.definition,1);
  for(const sample of s.examples||[])collect(sample,.65);
  return profile;
 });
 return profiles.map((profile,i)=>{
  const cues=new Map();
  for(const [token,strength] of profile){
   if(owners.get(token)>1)continue;
   const [idf,...neighbors]=topics[token];
   for(const term of [token,...neighbors]){
    if(term===lemma||!index.has(term)||(term!==token&&owners.has(term)))continue;
    const at=nearest(index.get(term),line);
    const distance=Math.abs(at-line);
    const value=idf*strength*(term===token?1:.38)*(distance?1/(1+.18*distance):1.5);
    const cue={term,at,value,direct:term===token,definition:strength===1};
    if(!cues.has(term)||cues.get(term).value<value)cues.set(term,cue);
   }
  }
  const strongest=[...cues.values()].sort((a,b)=>b.value-a.value).slice(0,5);
  return {sense:senses[i],cues:strongest,score:strongest.reduce((n,c)=>n+c.value,0)};
 }).sort((a,b)=>b.score-a.score);
}

// Use the learner grade only to break a weak initial homograph choice.
// A missing grade is unknown, not a strict ordering between rare senses.
function basicNoun(senses,part,current){
 const e=part.dictionaryEvidence;
 const spelling=e.hanja&&e.hanja===current&&!senses.some(s=>s.labels.includes(current));
 // The dictionary's first label may belong to another part of speech.
 const incompatible=e.senses.some(s=>s.pos&&s.pos!=='명사'&&s.labels.includes(current))&&
  !senses.some(s=>s.labels.includes(current));
 if(e.preference||(!spelling&&(e.pos!=='NNG'||part.translationSource!=='KRDICT'||
    (!incompatible&&!senses[0]?.labels.includes(current)))))return null;
 const grade=s=>/^[123]급$/u.test(s.level)?Number(s.level[0]):Infinity;
 const min=Math.min(...senses.map(grade));
 if(!Number.isFinite(min))return null;
 const basic=senses.filter(s=>grade(s)===min);
 const ids=new Set(basic.map(s=>s.entryId));
 if(ids.size!==1||!basic[0].entryId||(!incompatible&&ids.has(senses[0].entryId))||figurative(basic[0]))return null;
 // Protect an attested adjacent pair even on very short lines.
 const tokens=e.source?.split(/\s+/u)||[];
 const index=tokens.findIndex(w=>w.startsWith(e.lemma));
 if(index<0||tokens.filter(w=>w.startsWith(e.lemma)).length!==1)return null;
 const pairs=[tokens.slice(Math.max(0,index-1),index+1),tokens.slice(index,index+2)]
  .filter(pair=>pair.length===2&&pair.every(w=>/^[가-힣]+$/u.test(w))).map(pair=>pair.join(' '));
 if(senses.some(s=>!ids.has(s.entryId)&&s.examples.some(text=>pairs.some(pair=>text.includes(pair)))))return null;
 return basic[0];
}

// Check the actual object and its case marker before preferring a
// transitive sense. A compound suffix alone cannot displace an already
// compatible meaning. Never join separate lines or use a predicted gloss.
function objectSense(e,senses,part,parts,topics){
 const {frame}=e;
 if(e.pos!=='VV'||!frame||frame.continued||!/[을를]$/u.test(frame.surface))return null;
 const verbs=senses.filter(s=>/\d+[을를]/u.test(s.pattern));
 if(!verbs.length)return null;
 const matching=verbs.filter(s=>s.labels.includes(part.gloss));
 const direct=verbs.filter(s=>s.examples.some(text=>text.split(/\s+/u).includes(frame.surface)));
 if(direct.length)return direct.length===1?direct[0]:null;
 if(matching.length)return null;
 const compounds=verbs.filter(s=>s.examples.some(text=>text.split(/\s+/u).some(w=>w.endsWith(frame.surface))));
 if(compounds.length)return compounds.length===1?compounds[0]:null;
 // The noun example must attest the complete pair. A distinctive word
 // in its definition must also identify a unique verb definition.
 const nouns=parts.filter(p=>p.dictionaryEvidence?.lemma===frame.anchor);
 if(nouns.length!==1||nouns[0].source==='custom')return null;
 const pair=frame.surface+' '+part.text;
 const attested=(nouns[0].dictionaryEvidence.senses||[]).filter(s=>s.pos==='명사'&&
  s.examples.some(text=>text.split(/[^가-힣 ]/u).some(clause=>(' '+clause+' ').includes(' '+pair+' '))));
 if(attested.length!==1)return null;
 const cues=terms(attested[0].definition,topics);
 const linked=verbs.filter(s=>[...terms(s.definition,topics)].some(w=>cues.has(w)&&topics[w][0]>=3));
 return linked.length===1?linked[0]:null;
}

function choose(part,line,index,topics,context,score,parts,semantics){
 const e=part.dictionaryEvidence;
 if(!e?.senses?.length||part.source==='custom'||part.idiom?.show||part.unverifiedGloss)return null;
 const category=posMap[e.pos]||(e.hanja?'명사':null);
 if(!['명사','동사','형용사'].includes(category))return null;
 const senses=e.senses.filter(s=>s.pos===category);
 const current=part.gloss;
 const info=(sense,gloss,cues=[])=>({id:sense.id,gloss,description:sense.description,
  figurative:Boolean(figurative(sense)),cues:cues.map(({term,at})=>({term,line:at+1}))});
 const matching=senses.filter(s=>s.labels.includes(current));
 // Describe the dictionary sense, without claiming author intent.
 const existing=matching.length===1&&figurative(matching[0])?info(matching[0],current):null;
 if(!index||senses.length<2||!current||part.type==='loan'||e.frame?.continued)return existing;
 if(score(current,context)>0||part.translationSource?.startsWith('Wiktionary'))return existing;
 const anchored=context&&senses.some(s=>s.labels.some(l=>score(l,context)>=102));
 if(!context.trim()&&part.source!=='grammar-evidence'){
  const resolved=specificPredicate(e,senses,current);
  if(resolved){
   const object=/[을를]$/u.test(e.frame?.surface||'');
   return {...info(resolved.sense,resolved.label),reason:object?'object':'predicate',
    object:object?e.frame.surface:undefined,argument:e.frame?.surface};
  }
 }
 if(!anchored&&e.frame){
  const verb=objectSense(e,senses,part,parts,topics);
  if(verb&&(!e.preference?.strong||e.preference.sense===verb)&&!verb.labels.includes(current)){
   const label=verb.labels.find(l=>/^[㐀-鿿]{1,10}$/u.test(l));
   if(label)return {...info(verb,label),reason:'object',object:e.frame.surface};
  }
 }
 if(e.preference?.strong)return existing;
 const ranked=rank(senses,e.lemma,topics,index,line);
 const {sense,cues,score:best}=ranked[0];
 const direct=cues.filter(c=>c.direct);
 const local=direct.some(c=>c.at===line);
 // Related words can reinforce, but never replace, a direct match.
 // A single cue must be a distinctive term from the definition.
 const distinctive=direct.length&&direct[0].definition;
 const conflicting=ranked.slice(1).some(r=>r.cues.some(c=>c.direct&&c.at===line));
 const reliable=direct.length&&best>=3.5&&best-ranked[1].score>=2&&
   (cues.length>=2||(distinctive&&(!local||figurative(sense))))&&
   (local||(!conflicting&&(direct.length>=2||distinctive)));
 if(!reliable){
  const specificLabel=sense=>sense.labels.find(l=>/^[㐀-鿿]{1,10}$/u.test(l)&&!senses.some(s=>s!==sense&&s.labels.includes(l)));
  const untranslated=e.hanja&&current===e.hanja&&matching.length!==1;
  // Require agreement from both usage and example models before
  // suggesting a metaphor with no subtitle or decisive stanza evidence.
  const checkMetaphor=!context.trim()&&!existing&&senses.some(figurative);
  if(!anchored&&e.source&&!e.fragment&&(untranslated||existing||checkMetaphor)){
   const next=usageDecision(senses,e.lemma,e.source,current);
   if(next&&next.margin>=.9&&(figurative(next.sense)?checkMetaphor:(untranslated||existing))){
    const legacy=exampleDecision(senses,e.lemma,e.source);
    const label=specificLabel(next.sense);
    if(label&&legacy?.sense===next.sense)return {...info(next.sense,label),reason:'consensus'};
   }
  }
  const eligible=!anchored&&e.source&&!e.fragment&&!existing&&part.source!=='grammar-evidence';
  if(eligible&&semantics?.aliases&&context&&current.length>=2){
   const alias=synonymDecision(semantics.aliases,senses,e.lemma,context&&e.normalize?e.normalize(context):context);
   // A paraphrase within the same entry cannot invalidate the spelling.
   if(alias&&e.hanja===current&&matching.some(s=>s.entryId&&s.entryId===alias.sense.entryId))return existing;
   if(alias&&!figurative(alias.sense)&&!alias.sense.labels.includes(current)&&
      (category==='명사'||e.preference?.sense===alias.sense||context.trim()===alias.alias)){
    return {...info(alias.sense,alias.label),reason:'synonym',alias:alias.alias};
   }
   if(alias)return existing;
  }
  if(!anchored&&!existing&&(!direct.length||best<2)){
   const fallback=basicNoun(senses,part,current);
   const label=fallback&&specificLabel(fallback);
   if(label)return {...info(fallback,label),reason:'grade'};
  }
  if(eligible&&semantics?.vectors&&matching.length!==1){
   const v=vectorDecision(semantics.vectors,senses,e.lemma,e.source);
   // A shared label may be narrowed within its existing senses. Changing
   // the reading requires unresolved Hanja or corroborating Korean evidence.
   if(v&&v.score>=.55&&v.margin>=.15&&!figurative(v.sense)&&
      v.sense.labels[0]!==current&&(untranslated||matching.includes(v.sense)||e.preference?.sense===v.sense)){
    const label=specificLabel(v.sense);
    if(label)return {...info(v.sense,label,[{term:v.term,at:line}]),reason:'vector',neighbor:v.neighbor};
   }
  }
  // An explicit figurative tag alone does not prove a figurative use.
  // Ask the usage model to distinguish it from competing literal readings.
  if(existing||context||!senses.some(figurative)||!e.source||e.fragment)return existing;
  const decision=exampleDecision(senses,e.lemma,e.source);
  if(!decision||decision.margin<1.1||!figurative(decision.sense))return null;
  const specific=decision.sense.labels.find(l=>/^[㐀-鿿]{2,10}$/u.test(l)&&!senses.some(s=>s!==decision.sense&&s.labels.includes(l)));
  return specific?info(decision.sense,specific):null;
 }
 if(sense.labels.includes(current)&&matching.length===1)return figurative(sense)?info(sense,current,cues):null;
 const labels=sense.labels.filter(l=>/^[㐀-鿿]{1,10}$/u.test(l)&&!senses.some(s=>s!==sense&&s.labels.includes(l)));
 // A useful specific label may also occur as one of several synonyms
 // of a different sense. Require two direct matches in the definition to refine an ambiguous label.
 if(!labels.length&&direct.length>=2&&direct.every(c=>c.definition)&&matching.length){
  const alias=sense.labels.find(l=>/^[㐀-鿿]{2,8}$/u.test(l)&&l!==current);
  if(alias)labels.push(alias);
 }
 if(!labels.length)return existing;
 // Neighboring lines cannot override a literal translation of a competing sense.
 if(senses.some(s=>s!==sense&&s.labels.some(l=>score(l,context)>=102)))return existing;
 const gloss=labels.find(l=>score(l,context)>=102)||labels[0];
 return info(sense,gloss,cues);
}

export function applyStanzaSenses(lines,translations,topics,joinLines,score,semantics){
 const indices=topics?indexStanzas(lines,topics,joinLines):[];
 return lines.map((parts,i)=>parts.map(part=>{
  const ctx=translations[i]?.text||'';
  const semantic=choose(part,i,indices[i],topics,ctx,score,parts,semantics);
  if(semantic)return {...part,semantic};
  if(!part.semantic)return part;
  const clean={...part};
  delete clean.semantic;
  return clean;
 }));
}
