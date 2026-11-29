import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dictionaryShard,dictionaryGloss,keyForLemma,getDictionaryConverter} from '../src/krdict.js';
import {rankKoreanSenses} from '../src/korean-sense.js';
import {phraseEvidence,senseOptions} from '../src/sense-selection.js';
import {DICTIONARY_BASE} from '../src/krdict.js';
const cases=JSON.parse(readFileSync(new URL('./sense-cases.json',import.meta.url),'utf8'));
const convert=await getDictionaryConverter();
const rows=[];
// Report a dictionary-order baseline alongside reference-context ranking.
for(const c of cases){
 let gloss='',baseline='',candidate='',error=null;
 try{
  const shard=await dictionaryShard(keyForLemma(c.lemma));
  baseline=dictionaryGloss(shard?.[c.lemma],convert,'');
  gloss=dictionaryGloss(shard?.[c.lemma],convert,c.reference);
  const core=await dictionaryShard(keyForLemma(c.lemma),{baseUrl:DICTIONARY_BASE.replace('/tr/zh/','/core/')});
  candidate=rankKoreanSenses(shard?.[c.lemma],core?.[c.lemma],c.lemma,c.source,convert,c.reference,gloss,phraseEvidence,senseOptions);
 }catch(e){error=String(e);}
 rows.push({...c,gloss,candidate,candidatePass:!!candidate&&c.acceptedContains.some(x=>candidate.includes(x)),baseline,baselinePass:!!baseline&&c.acceptedContains.some(x=>baseline.includes(x)),error,pass:!!gloss&&c.acceptedContains.some(x=>gloss.includes(x))});
}
const summary={total:rows.length,covered:rows.filter(x=>x.gloss).length,passed:rows.filter(x=>x.pass).length,errors:rows.filter(x=>x.error).length,baselinePassed:rows.filter(x=>x.baselinePass).length,candidatePassed:rows.filter(x=>x.candidatePass).length,metric:'dictionary selection with reference Chinese context and supplied gold lemma; not full annotation accuracy'};
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/sense.json',JSON.stringify({summary,rows},null,2));
console.log(JSON.stringify(summary));
