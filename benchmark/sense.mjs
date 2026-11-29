import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dictionaryShard,dictionaryGloss,keyForLemma,getDictionaryConverter} from '../src/krdict.js';
const cases=JSON.parse(readFileSync(new URL('./sense-cases.json',import.meta.url),'utf8'));
const convert=await getDictionaryConverter();
const rows=[];
for(const c of cases){
 let gloss='',error=null;
 try{
  const shard=await dictionaryShard(keyForLemma(c.lemma));
  gloss=dictionaryGloss(shard?.[c.lemma],convert,c.reference);
 }catch(e){error=String(e);}
 rows.push({...c,gloss,error,pass:!!gloss&&c.acceptedContains.some(x=>gloss.includes(x))});
}
const summary={total:rows.length,covered:rows.filter(x=>x.gloss).length,passed:rows.filter(x=>x.pass).length,errors:rows.filter(x=>x.error).length,metric:'dictionary selection with reference Chinese context and supplied gold lemma; not full annotation accuracy'};
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/sense.json',JSON.stringify({summary,rows},null,2));
console.log(JSON.stringify(summary));
