// Definition-only co-occurrence graph from the pinned Korean Basic Dictionary.
// No example sentences, Chinese labels or test answers are used here.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {topicTerms} from '../src/topic-terms.js';
import {DICTIONARY_REVISION} from '../src/krdict.js';
const base='public/krdict/'+DICTIONARY_REVISION+'/';
const files=readdirSync(base+'shards/core').sort();
const nouns=new Set(),docs=[];
for(const file of files){
 const shard=JSON.parse(readFileSync(base+'shards/core/'+file,'utf8'));
 for(const [head,entries] of Object.entries(shard)){
  if(!/^[가-힣]+$/u.test(head))continue;
  for(const entry of entries){
   if(entry.p==='명사'&&head.length>=2)nouns.add(head);
   for(const {d} of entry.s)if(d)docs.push([head,d]);
  }
 }
}
const counts=new Map(),edges=new Map();
const add=(map,key)=>map.set(key,(map.get(key)||0)+1);

for(const [head,definition] of docs){
 const tokens=new Set();
 if(nouns.has(head))tokens.add(head);
 for(const word of topicTerms(definition,w=>nouns.has(w)))tokens.add(word);
 for(const a of tokens){
  add(counts,a);
  if(!edges.has(a))edges.set(a,new Map());
  for(const b of tokens)if(a!==b)add(edges.get(a),b);
 }
}
const lexicon={};
for(const [word,n] of counts){
 if(n<2||n>1200)continue;
 const links=[];
 for(const [other,m] of edges.get(word)){
  if(m<2||counts.get(other)>1200)continue;
  // Smoothed cosine with a minimum support, limiting rare coincidences.
  const similarity=m/Math.sqrt((n+5)*(counts.get(other)+5));
  if(similarity>=.085)links.push([other,similarity]);
 }
 links.sort((a,b)=>b[1]-a[1]);
 lexicon[word]=[Math.min(5,Math.round(Math.log(3000/n))),...links.slice(0,8).map(row=>row[0])];
}
writeFileSync(base+'topics-v1.json',JSON.stringify({revision:DICTIONARY_REVISION,lexicon}));
console.log(docs.length,'definitions,',Object.keys(lexicon).length,'terms');
