// Derive candidate translations only from the pinned KRDICT snapshot.
// Each edge needs independent confirmation from the user's Chinese sentence.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {Converter} from 'opencc-js';
import {senseOptions} from '../src/sense-selection.js';

const convert=Converter({from:'cn',to:'tw'});
const revision=process.argv[2]||readdirSync('public/krdict').find(f=>/^[a-f0-9]{40}$/.test(f));
const base='public/krdict/'+revision+'/shards/';
const read=path=>JSON.parse(readFileSync(base+path,'utf8'));
const files=readdirSync(base+'tr/zh').sort();
const nounLabels={},nouns=new Set(),groupsByLabel=new Map();
const verbCharacters=new Set(),occurrences=new Map(),rewordings=[],argumentsByVerb=[];
const predicates=new Set(),rows=[],compounds=new Set();
for(const file of files){
 const core=read('core/'+file),tr=read('tr/zh/'+file);
 for(const [word,groups] of Object.entries(tr)){
  if(!/^[가-힣]+$/u.test(word)||core[word]?.length!==groups.length)continue;
  for(const [i,group] of groups.entries()){
   const entry=core[word][i];
   if(!group||entry.s.length!==group.length)continue;
   const pos={'동사':'VV','형용사':'VA'}[entry.p];
   if(entry.p==="명사")nouns.add(word);
   if(pos)predicates.add(pos+word);
   for(const [j,row] of group.entries()){
    if(!row?.[0])continue;
    const all=senseOptions(row[0]).map(convert);
    if(entry.p==='명사'){
     for(const label of all)if(/^[㐀-鿿]$/u.test(label))(nounLabels[word]??=new Set()).add(label);
    }
    const explanation=convert(row[1]||'');
    if(pos==='VV'){
     argumentsByVerb.push([word,entry.s[j].d,explanation]);
     for(const l of all)if(l.length===1)verbCharacters.add(l);
    }
    const terms=new Set([...explanation.matchAll(/(?=([㐀-鿿]{2}))/gu)].map(m=>m[1]));
    for(const term of terms)occurrences.set(term,(occurrences.get(term)||0)+1);
    if(pos&&all.some(l=>l.length===2)){
     for(const label of all.filter(l=>l.length===2)){
      for(const term of terms)if(term[1]===label[0]&&term[0]!==label[1])rewordings.push(term);
      if(label!==all[0])for(const c of new Set(explanation)){
       if(explanation.split(c).length>=3)rewordings.push(c+label[1]);
      }
     }
    }
    if(all.length>1)groupsByLabel.set(JSON.stringify([all,convert(row[1]||'')]),all);
    const labels=all.filter(l=>/^[㐀-鿿]{2,5}$/u.test(l));
    for(const label of labels)if(label.length===2)compounds.add(label);
    if(pos&&labels.length)rows.push({word,pos,labels,definition:entry.s[j].d});
   }
  }
 }
}
const links={};
function add(word,pos,anchor,labels){
 if(!predicates.has(pos+word)||(anchor&&!nouns.has(anchor)))return;
 const group=links[word]??={};
 const byAnchor=group[pos]??={};
 byAnchor[anchor]=[...new Set([...(byAnchor[anchor]||[]),...labels])].sort();
}
for(const {word,pos,definition,labels} of rows){
 // Predicate at the end of a short definition. Require its adjacent nominal
 // argument (or explicit coordinated synonym) to avoid generic auxiliaries.
 const match=definition?.match(/(?:^| )([가-힣]+?)(?:이|가|을|를|에|으로|로|에서|에게) ([가-힣]+다)\.$/u);
 if(match&&match[2]!==word&&definition.split(' ').length<=8){
  add(match[2],pos,match[1],labels);
  const coordinated=definition.match(/^([가-힣]+?)(?:이나|나) /u);
  if(coordinated&&definition.split(' ').length===3)add(match[2],pos,coordinated[1],labels);
 }
 const pair=definition?.match(/^([가-힣]+)거나 ([가-힣]+다)\.$/u);
 if(pair&&pair[2]!==word)add(pair[2],pos,'',labels);
 // A compound verb may also be written as a noun with particle + verb.
 if(pos==='VV')for(let i=1;i<word.length-1;i++){
  const verb=word.slice(i);
  if(!/^(하다|되다|시키다|있다|없다)$/u.test(verb))add(verb,pos,word.slice(0,i),labels);
 }
}
// Avoid overly productive, weakly constrained collocations.
for(const group of Object.values(links))for(const byAnchor of Object.values(group)){
 for(const [key,labels] of Object.entries(byAnchor))if(labels.length>12)delete byAnchor[key];
}
// Retain only compounds that can be corroborated by a single sense.
// Drop generic characters shared between unrelated words or classifiers.
const peers={},eligible=new Set();
for(const [key,labels] of groupsByLabel){
 const description=JSON.parse(key)[1];
 const singles=labels.filter(l=>l.length===1);
 for(const a of singles)for(const b of singles)if(a!==b){
  if(compounds.has(a+b))eligible.add(a+b);
  if(!peers[a])peers[a]=new Set();
  peers[a].add(b);
 }
 for(const a of new Set([...labels.join('')])){
  if(!labels.some(l=>l.startsWith(a))||!labels.some(l=>l.endsWith(a)&&l.length>1))continue;
  for(const b of description)for(const term of [a+b,b+a])if(compounds.has(term))eligible.add(term);
 }
}
const anchors=new Set(Object.values(links).flatMap(g=>Object.keys(g.VV||{})));
// Match potential nominal arguments in both languages of one definition.
// Require the translated object to end a recurrent Chinese two-character word.
const endings=new Map();
for(const [term,count] of occurrences)if(count>=4&&verbCharacters.has(term[0])&&!/[的在和及與等或被之是一不為有沒把對也能]/u.test(term[0])){
 if(!endings.has(term[1]))endings.set(term[1],[]);
 endings.get(term[1]).push(term);
}
const objectsInDefinitions={};
for(const [word,def,explanation] of argumentsByVerb){
 for(const m of (def||'').matchAll(/(?:^| )([가-힣]+?)(?:을|를|이|가|이나|나|으로|,| 등)(?= |$)/gu)){
  const noun=m[1];
  for(const c of nounLabels[noun]||[]){
   if(!explanation.includes(c)||!endings.has(c)||endings.get(c).length>8)continue;
   const byNoun=objectsInDefinitions[word]??={};
   byNoun[noun]=[...new Set([...(byNoun[noun]||[]),...endings.get(c)])].sort();
  }
 }
}
const objects=Object.fromEntries(Object.entries(nounLabels).filter(([n])=>anchors.has(n)).map(([n,labels])=>[n,[...labels].sort().join('')]));
const phrases=[...new Set(rewordings)].filter(t=>compounds.has(t)||occurrences.get(t)>=4).sort().join(' ');
writeFileSync('src/gloss-links.json',JSON.stringify({revision,links,objects,objectsInDefinitions,phrases,peers:Object.fromEntries(Object.entries(peers).map(([a,b])=>[a,[...b].sort().join('')])),compounds:[...eligible].sort().join(' ')})+'\n');
console.log(Object.keys(links).length,eligible.size);
