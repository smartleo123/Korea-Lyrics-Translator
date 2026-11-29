import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dictionaryShard,dictionaryGloss,keyForLemma,getDictionaryConverter} from '../src/krdict.js';
import {rankKoreanSenses,rankDiscriminativeSenses,validSense} from '../src/korean-sense.js';
import {phraseEvidence,senseOptions} from '../src/sense-selection.js';
import {DICTIONARY_BASE} from '../src/krdict.js';
const cases=[...JSON.parse(readFileSync(new URL('./sense-cases.json',import.meta.url),'utf8')),...JSON.parse(readFileSync(new URL('./sense-holdout.json',import.meta.url),'utf8')),...JSON.parse(readFileSync(new URL('./sense-unseen.json',import.meta.url),'utf8'))];
const convert=await getDictionaryConverter();
const rows=[];
const {loadBenchmarkAnalyzer}=await import('./analyzer.mjs');
const analyzer=await loadBenchmarkAnalyzer();
// Report a dictionary-order baseline alongside reference-context ranking.
for(const c of cases){
 let gloss='',baseline='',candidate='',legacyCandidate='',frameCandidate='',oracle=false,definitionOracle=false,error=null;
 try{
  const shard=await dictionaryShard(keyForLemma(c.lemma));
  const candidates=(shard?.[c.lemma]||[]).flatMap(group=>Array.isArray(group)?group:[]).filter(row=>Array.isArray(row)&&typeof row[0]==='string');
  oracle=candidates.some(row=>senseOptions(row[0]).map(convert).filter(x=>validSense(x)&&x.length<=32).some(label=>c.acceptedContains.some(a=>label.includes(a))));
  definitionOracle=candidates.some(row=>c.acceptedContains.some(a=>convert(row[1]||'').includes(a)));
  baseline=dictionaryGloss(shard?.[c.lemma],convert,'');
  gloss=dictionaryGloss(shard?.[c.lemma],convert,c.reference);
  const core=await dictionaryShard(keyForLemma(c.lemma),{baseUrl:DICTIONARY_BASE.replace('/tr/zh/','/core/')});
  const tokens=analyzer.analyze(c.source);
  const root=c.lemma.endsWith('다')?c.lemma.slice(0,-1):c.lemma;
  const pos=tokens.find(t=>t.text===root)?.pos;
  const opts={pos,tokens,roots:tokens.filter(t=>/^(NNG|NNP|VV|VA|MAG)$/.test(t.pos)).map(t=>t.text)};
  legacyCandidate=rankKoreanSenses(shard?.[c.lemma],core?.[c.lemma],c.lemma,c.source,convert,c.reference,gloss,phraseEvidence,senseOptions,opts);
  candidate=rankDiscriminativeSenses(shard?.[c.lemma],core?.[c.lemma],c.lemma,c.source,convert,c.reference,gloss,phraseEvidence,senseOptions,opts);
  frameCandidate=rankDiscriminativeSenses(shard?.[c.lemma],core?.[c.lemma],c.lemma,c.source,convert,c.reference,gloss,phraseEvidence,senseOptions,{...opts,useFrame:true});
 }catch(e){error=String(e);candidate=gloss;}
 rows.push({...c,gloss,candidate,legacyCandidate,frameCandidate,framePass:!!frameCandidate&&c.acceptedContains.some(x=>frameCandidate.includes(x)),oracle,definitionOracle,legacyPass:!!legacyCandidate&&c.acceptedContains.some(x=>legacyCandidate.includes(x)),candidatePass:!!candidate&&c.acceptedContains.some(x=>candidate.includes(x)),baseline,baselinePass:!!baseline&&c.acceptedContains.some(x=>baseline.includes(x)),error,pass:!!gloss&&c.acceptedContains.some(x=>gloss.includes(x))});
}
const holdout=rows.filter(x=>x.split==='holdout');
const unseen=rows.filter(x=>x.split==='unseen-lemma');
const development=rows.filter(x=>x.split!=='unseen-lemma');
const unseenSummary={total:unseen.length,passed:unseen.filter(x=>x.pass).length,candidatePassed:unseen.filter(x=>x.candidatePass).length,regressed:unseen.filter(x=>x.pass&&!x.candidatePass).length};
const oracleSummary=r=>({total:r.length,labelOracle:r.filter(x=>x.oracle).length,definitionOnly:r.filter(x=>!x.oracle&&x.definitionOracle).length,neither:r.filter(x=>!x.oracle&&!x.definitionOracle).length,legacyPassed:r.filter(x=>x.legacyPass).length,rankingMisses:r.filter(x=>x.oracle&&!x.candidatePass).length});
const summary={frameExperiment:{passed:rows.filter(x=>x.framePass).length,unseenPassed:unseen.filter(x=>x.framePass).length,regressed:rows.filter(x=>x.candidatePass&&!x.framePass).length,improved:rows.filter(x=>!x.candidatePass&&x.framePass).length},oracle:oracleSummary(rows),unseenOracle:oracleSummary(unseen),unseen:unseenSummary,development:{total:development.length,passed:development.filter(x=>x.pass).length,candidatePassed:development.filter(x=>x.candidatePass).length},analyzer:analyzer.name,holdout:{total:holdout.length,passed:holdout.filter(x=>x.pass).length,candidatePassed:holdout.filter(x=>x.candidatePass).length,regressed:holdout.filter(x=>x.pass&&!x.candidatePass).length},changed:rows.filter(x=>x.candidate!==x.gloss).length,improved:rows.filter(x=>x.candidatePass&&!x.pass).length,regressed:rows.filter(x=>x.pass&&!x.candidatePass).length,total:rows.length,covered:rows.filter(x=>x.gloss).length,passed:rows.filter(x=>x.pass).length,errors:rows.filter(x=>x.error).length,baselinePassed:rows.filter(x=>x.baselinePass).length,candidatePassed:rows.filter(x=>x.candidatePass).length,metric:'dictionary selection with reference Chinese context and supplied gold lemma; not full annotation accuracy'};
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/sense.json',JSON.stringify({summary,rows},null,2));
console.log(JSON.stringify(summary));
for(const row of rows.filter(x=>!x.candidatePass||x.candidatePass!==x.pass))
 console.log(JSON.stringify({id:row.id,lemma:row.lemma,source:row.source,expected:row.acceptedContains,old:row.gloss,new:row.candidate,error:row.error}));
// Keep experimental ranking disabled unless coverage is complete and the
// candidate improves the same-case baseline without introducing regressions.
writeFileSync('public/sense-quality.json',JSON.stringify({ranker:'discriminative-v2',enabled:summary.errors===0&&summary.covered===summary.total&&summary.candidatePassed>summary.passed&&summary.regressed===0&&summary.holdout.candidatePassed>=summary.holdout.passed&&unseenSummary.total>=60&&unseenSummary.candidatePassed/unseenSummary.total>=0.95&&unseenSummary.regressed===0,summary},null,2));
