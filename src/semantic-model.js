import {topicTerms} from './topic-terms.js';

export function decodeVectors(model,revision){
 const {words,dim,data}=model;
 if(model.revision!==revision||dim!==96||!Array.isArray(words)||!words.length||
  words.length>50000||typeof data!=='string'||data.length!==words.length*dim*4/3)throw Error('Invalid Korean model');
 const bytes=Int8Array.from(atob(data),c=>c.charCodeAt(0));
 const vectors=new Map();
 for(const [i,word] of words.entries()){
  const row=bytes.subarray(i*dim,(i+1)*dim);
  const norm=Math.hypot(...row);
  if(typeof word!=='string'||!/^[가-힣]+$/u.test(word)||vectors.has(word)||row.length!==dim||norm<120||norm>134)
   throw Error('Invalid Korean vector');
  vectors.set(word,Float32Array.from(row,x=>x/norm));
 }
 return vectors;
}

export function decodeAliases(model,revision){
 const {pairs}=model;
 if(model.revision!==revision||!Array.isArray(pairs)||!pairs.length||pairs.length>150000)throw Error('Invalid Chinese model');
 const aliases=new Map();
 for(const [pos,label,alias,exclude] of pairs){
  if(!['명사','동사','형용사'].includes(pos)||!/^[㐀-鿿]{1,8}$/u.test(label)||!/^[㐀-鿿]{2,8}$/u.test(alias)||
    !Array.isArray(exclude)||exclude.length>2||!exclude.every(w=>/^[가-힣]+$/u.test(w)))throw Error('Invalid synonym');
  const key=pos+label;
  if(!aliases.has(key))aliases.set(key,[]);
  aliases.get(key).push({alias,exclude});
 }
 return aliases;
}

export async function loadSemantics(base,revision,fetcher=fetch){
 async function load(name,decode){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),5000);
  try{
   const res=await fetcher(base+name+'-v1.json',{signal:controller.signal});
   return res.ok?decode(await res.json(),revision):null;
  }catch{return null;}
  finally{clearTimeout(timer);}
 }
 const [vectors,aliases]=await Promise.all([load('vectors',decodeVectors),load('aliases',decodeAliases)]);
 return {vectors,aliases};
}

// Direct links only. Never infer a synonym by chaining through a homonym.
export function synonymDecision(aliases,senses,lemma,context){
 if(!aliases||!context)return null;
 const clauses=context.normalize('NFKC').split(/[\p{P}\p{S}\r\n]+/u).map(x=>x.replace(/[ \t　\u200b]/gu,''));
 let best=null;
 for(const sense of senses)for(const label of sense.labels){
  for(const {alias,exclude} of aliases.get(sense.pos+label)||[]){
   if(exclude.includes(lemma)||!clauses.some(x=>x.includes(alias)))continue;
   if(best&&best.sense!==sense)return null;
   if(!best||best.alias.length<alias.length)best={sense,label,alias};
  }
 }
 return best;
}

function cosine(a,b){
 let dot=0;
 for(let i=0;i<a.length;i++)dot+=a[i]*b[i];
 return dot;
}

// Match a context noun to distinctive nouns in the definition or usages.
// Common terms shared by competing senses cannot distinguish them.
export function vectorDecision(vectors,senses,lemma,source){
 if(!vectors||!source)return null;
 const terms=text=>topicTerms(text,w=>vectors.has(w));
 // A distant noun in a long line can refer to an unrelated clause.
 const units=source.match(/[가-힣]+/gu)||[];
 const stem=senses[0]?.pos!=='명사'&&lemma.endsWith('다')?lemma.slice(0,-1):lemma;
 const at=units.findIndex(w=>w.startsWith(stem));
 if(at<0||units.some((w,i)=>i!==at&&w.startsWith(stem)))return null;
 // Remove the entire target before stripping particles (e.g. 보도 ≠ 보 + 도).
 const query=terms([...units.slice(Math.max(0,at-3),at),...units.slice(at+1,at+4)].join(' '));
 query.delete(stem);
 query.delete(lemma);
 if(!query.size)return null;
 const owners=new Map();
 const profiles=senses.map(s=>{
  const profile=terms(s.definition);
  for(const ex of s.examples||[])for(const word of terms(ex))profile.add(word);
  profile.delete(lemma);
  for(const word of profile)owners.set(word,(owners.get(word)||0)+1);
  return profile;
 });
 const ranked=profiles.map((profile,i)=>{
  let score=0,term,neighbor;
  for(const word of profile){
   if(owners.get(word)>1)continue;
   for(const token of query){
    const similarity=cosine(vectors.get(word),vectors.get(token));
    if(similarity>score){score=similarity;term=token;neighbor=word;}
   }
  }
  return {sense:senses[i],score,term,neighbor};
 }).sort((a,b)=>b.score-a.score);
 return ranked[0]?.term?{...ranked[0],margin:ranked[0].score-(ranked[1]?.score||0)}:null;
}
