import {topicTerms} from './topic-terms.js';
import {exampleDecision} from './example-features.js';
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
  for(const p of parts)if(p.lexicalPos==='NNG'&&topics[p.lemma])words.add(p.lemma);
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

function choose(part,line,index,topics,context,score){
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
 if(score(current,context)>0||e.preference?.strong||part.translationSource?.startsWith('Wiktionary'))return existing;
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

export function applyStanzaSenses(lines,translations,topics,joinLines,score){
 const indices=topics?indexStanzas(lines,topics,joinLines):[];
 return lines.map((parts,i)=>parts.map(part=>{
  const ctx=translations[i]?.text||'';
  const semantic=choose(part,i,indices[i],topics,ctx,score);
  if(semantic)return {...part,semantic};
  if(!part.semantic)return part;
  const clean={...part};
  delete clean.semantic;
  return clean;
 }));
}
