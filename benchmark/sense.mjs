import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dictionaryShard,dictionaryGloss,keyForLemma,getDictionaryConverter} from '../src/krdict.js';
import {rankKoreanSenses} from '../src/korean-sense.js';
import {phraseEvidence,senseOptions} from '../src/sense-selection.js';
import {DICTIONARY_BASE} from '../src/krdict.js';
const cases=[...JSON.parse(readFileSync(new URL('./sense-cases.json',import.meta.url),'utf8')),...JSON.parse(readFileSync(new URL('./sense-holdout.json',import.meta.url),'utf8'))];
const convert=await getDictionaryConverter();
const rows=[];
let garu;try{const {Garu}=await import('garu-ko');garu=await Garu.load();}catch(e){console.warn('Morphology unavailable',String(e));}
// Report a dictionary-order baseline alongside reference-context ranking.
for(const c of cases){
 let gloss='',baseline='',candidate='',error=null;
 try{
  const shard=await dictionaryShard(keyForLemma(c.lemma));
  baseline=dictionaryGloss(shard?.[c.lemma],convert,'');
  gloss=dictionaryGloss(shard?.[c.lemma],convert,c.reference);
  const core=await dictionaryShard(keyForLemma(c.lemma),{baseUrl:DICTIONARY_BASE.replace('/tr/zh/','/core/')});
  const tokens=garu?.analyze(c.source).tokens||[];
  const root=c.lemma.endsWith('다')?c.lemma.slice(0,-1):c.lemma;
  const pos=tokens.find(t=>t.text===root)?.pos;
  candidate=rankKoreanSenses(shard?.[c.lemma],core?.[c.lemma],c.lemma,c.source,convert,c.reference,gloss,phraseEvidence,senseOptions,{pos,roots:tokens.filter(t=>/^(NNG|NNP|VV|VA|MAG)$/.test(t.pos)).map(t=>t.text)});
 }catch(e){error=String(e);candidate=gloss;}
 rows.push({...c,gloss,candidate,candidatePass:!!candidate&&c.acceptedContains.some(x=>candidate.includes(x)),baseline,baselinePass:!!baseline&&c.acceptedContains.some(x=>baseline.includes(x)),error,pass:!!gloss&&c.acceptedContains.some(x=>gloss.includes(x))});
}
const holdout=rows.filter(x=>x.split==='holdout');
const summary={holdout:{total:holdout.length,passed:holdout.filter(x=>x.pass).length,candidatePassed:holdout.filter(x=>x.candidatePass).length,regressed:holdout.filter(x=>x.pass&&!x.candidatePass).length},changed:rows.filter(x=>x.candidate!==x.gloss).length,improved:rows.filter(x=>x.candidatePass&&!x.pass).length,regressed:rows.filter(x=>x.pass&&!x.candidatePass).length,total:rows.length,covered:rows.filter(x=>x.gloss).length,passed:rows.filter(x=>x.pass).length,errors:rows.filter(x=>x.error).length,baselinePassed:rows.filter(x=>x.baselinePass).length,candidatePassed:rows.filter(x=>x.candidatePass).length,metric:'dictionary selection with reference Chinese context and supplied gold lemma; not full annotation accuracy'};
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/sense.json',JSON.stringify({summary,rows},null,2));
console.log(JSON.stringify(summary));
for(const row of rows.filter(x=>!x.candidatePass||x.candidatePass!==x.pass))
 console.log(JSON.stringify({id:row.id,lemma:row.lemma,source:row.source,expected:row.acceptedContains,old:row.gloss,new:row.candidate,error:row.error}));
// Keep experimental ranking disabled unless coverage is complete and the
// candidate improves the same-case baseline without introducing regressions.
writeFileSync('public/sense-quality.json',JSON.stringify({enabled:summary.errors===0&&summary.covered===summary.total&&summary.candidatePassed>summary.passed&&summary.regressed===0&&summary.holdout.candidatePassed>=summary.holdout.passed,summary},null,2));
