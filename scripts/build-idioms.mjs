// Korean Basic Dictionary idioms, derived from basickorean-vocab (CC BY-SA 2.0 KR).
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {Converter} from 'opencc-js';
import {validSense} from '../src/korean-sense.js';
const convert=Converter({from:'cn',to:'tw'});
const revision=process.argv[2]||readdirSync('public/krdict').find(f=>/^[a-f0-9]{40}$/.test(f));
const base='public/krdict/'+revision+'/shards/';
const read=path=>JSON.parse(readFileSync(base+path,'utf8'));
const index=new Map();
for(const file of readdirSync(base+'tr/zh').sort()){
 const core=read('core/'+file),tr=read('tr/zh/'+file);
 for(const [key,groups] of Object.entries(tr)){
  const entries=core[key];
  if(entries?.length!==1||entries[0].u!=='관용구'||entries[0].s.length!==1||
     groups?.length!==1||groups[0]?.length!==1)continue;
  const phrase=key.replace(/\(([을를이가])\)/gu,'$1');
  if(!/^[가-힣]+(?: [가-힣]+){1,4}다$/u.test(phrase))continue;
  const label=groups[0][0]?.[0];
  if(!validSense(label))continue;
  // Literal explanations often precede the figurative reading.
  const gloss=convert(label.split(/[;；]/u).at(-1).split(/[，,、/／]/u)[0].trim());
  if(!/^[㐀-鿿]{2,10}$/u.test(gloss)||!validSense(gloss))continue;
  index.set(phrase,index.has(phrase)?null:gloss);
 }
}
const phrases=Object.fromEntries([...index].filter(([,v])=>v).sort(([a],[b])=>a<b?-1:1));
writeFileSync('src/idioms.json',JSON.stringify({revision,phrases})+'\n');
console.log(Object.keys(phrases).length,'idioms');
