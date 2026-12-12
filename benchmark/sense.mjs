import {predicateAnchor,supplementGloss} from '../src/gloss-refinement.js';
import {contextSenses,contextualGloss} from '../src/context-ranker.js';
import {releasedShard} from './release-dictionary.mjs';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dictionaryShard,dictionaryGloss,legacyDictionaryGloss,previousDictionaryGloss,keyForLemma,getDictionaryConverter} from '../src/krdict.js';
import {rankKoreanSenses,rankDiscriminativeSenses,validSense} from '../src/korean-sense.js';
import {phraseEvidence,senseOptions} from '../src/sense-selection.js';
import {DICTIONARY_BASE} from '../src/krdict.js';
import {rankOccurrenceSenses} from '../src/occurrence-sense.js';
import {translateLines} from '../src/line-translation.js';
const cases=[...JSON.parse(readFileSync(new URL('./sense-cases.json',import.meta.url),'utf8')),...JSON.parse(readFileSync(new URL('./sense-holdout.json',import.meta.url),'utf8')),...JSON.parse(readFileSync(new URL('./sense-unseen.json',import.meta.url),'utf8'))];
const convert=await getDictionaryConverter();
const rows=[],prepared=new Map();
const {loadBenchmarkAnalyzer}=await import('./analyzer.mjs');
const analyzer=await loadBenchmarkAnalyzer();
// Report a dictionary-order baseline alongside reference-context ranking.
for(const c of cases){
 let gloss='',previousGloss='',boundaryPrevious='',baseline='',candidate='',legacyCandidate='',frameCandidate='',occurrenceCandidate='',occurrenceReason='',oracle=false,definitionOracle=false,error=null;
 try{
  const shard=await dictionaryShard(keyForLemma(c.lemma),{fetcher:releasedShard});
  const candidates=(shard?.[c.lemma]||[]).flatMap(group=>Array.isArray(group)?group:[]).filter(row=>Array.isArray(row)&&typeof row[0]==='string');
  oracle=candidates.some(row=>senseOptions(row[0]).map(convert).filter(x=>validSense(x)&&x.length<=32).some(label=>c.acceptedContains.some(a=>label.includes(a))));
  definitionOracle=candidates.some(row=>c.acceptedContains.some(a=>convert(row[1]||'').includes(a)));
  baseline=dictionaryGloss(shard?.[c.lemma],convert,'');
  previousGloss=legacyDictionaryGloss(shard?.[c.lemma],convert,c.reference);
  gloss=dictionaryGloss(shard?.[c.lemma],convert,c.reference);
  boundaryPrevious=previousDictionaryGloss(shard?.[c.lemma],convert,c.reference);
  const core=await dictionaryShard(keyForLemma(c.lemma),{fetcher:releasedShard,baseUrl:DICTIONARY_BASE.replace('/tr/zh/','/core/')});
  const senses=contextSenses(core?.[c.lemma],shard?.[c.lemma],convert);
  gloss=contextualGloss(senses,c.lemma,c.source,convert(c.reference),gloss);
  const tokens=analyzer.analyze(c.source);
  const root=c.lemma.endsWith('다')?c.lemma.slice(0,-1):c.lemma;
  const pos=tokens.find(t=>t.text===root)?.pos;
  gloss=supplementGloss(gloss,convert(c.reference),{lemma:c.lemma,source:c.source,pos,senses,anchor:predicateAnchor(c.lemma,pos,tokens)}).gloss;
  const opts={pos,tokens,roots:tokens.filter(t=>/^(NNG|NNP|VV|VA|MAG)$/.test(t.pos)).map(t=>t.text)};
  const occurrence=rankOccurrenceSenses(shard?.[c.lemma],core?.[c.lemma],c.lemma,c.source,convert,c.reference,gloss,phraseEvidence,senseOptions,opts);
  occurrenceCandidate=occurrence.gloss;occurrenceReason=occurrence.reason;
  prepared.set(c.id,{tr:shard?.[c.lemma],core:core?.[c.lemma],opts});
  legacyCandidate=rankKoreanSenses(shard?.[c.lemma],core?.[c.lemma],c.lemma,c.source,convert,c.reference,gloss,phraseEvidence,senseOptions,opts);
  candidate=rankDiscriminativeSenses(shard?.[c.lemma],core?.[c.lemma],c.lemma,c.source,convert,c.reference,gloss,phraseEvidence,senseOptions,opts);
  frameCandidate=rankDiscriminativeSenses(shard?.[c.lemma],core?.[c.lemma],c.lemma,c.source,convert,c.reference,gloss,phraseEvidence,senseOptions,{...opts,useFrame:true});
 }catch(e){error=String(e);candidate=gloss;}
 rows.push({...c,gloss,boundaryPrevious,boundaryPreviousPass:!!boundaryPrevious&&c.acceptedContains.some(x=>boundaryPrevious.includes(x)),previousGloss,previousPass:!!previousGloss&&c.acceptedContains.some(x=>previousGloss.includes(x)),candidate,legacyCandidate,frameCandidate,occurrenceCandidate,occurrenceReason,occurrencePass:!!occurrenceCandidate&&c.acceptedContains.some(x=>occurrenceCandidate.includes(x)),framePass:!!frameCandidate&&c.acceptedContains.some(x=>frameCandidate.includes(x)),oracle,definitionOracle,legacyPass:!!legacyCandidate&&c.acceptedContains.some(x=>legacyCandidate.includes(x)),candidatePass:!!candidate&&c.acceptedContains.some(x=>candidate.includes(x)),baseline,baselinePass:!!baseline&&c.acceptedContains.some(x=>baseline.includes(x)),error,pass:!!gloss&&c.acceptedContains.some(x=>gloss.includes(x))});
}
const holdout=rows.filter(x=>x.split==='holdout');
const unseen=rows.filter(x=>x.split==='unseen-lemma');
const development=rows.filter(x=>x.split!=='unseen-lemma');
const unseenSummary={total:unseen.length,passed:unseen.filter(x=>x.pass).length,candidatePassed:unseen.filter(x=>x.candidatePass).length,regressed:unseen.filter(x=>x.pass&&!x.candidatePass).length};
const oracleSummary=r=>({total:r.length,labelOracle:r.filter(x=>x.oracle).length,definitionOnly:r.filter(x=>!x.oracle&&x.definitionOracle).length,neither:r.filter(x=>!x.oracle&&!x.definitionOracle).length,legacyPassed:r.filter(x=>x.legacyPass).length,rankingMisses:r.filter(x=>x.oracle&&!x.candidatePass).length});
const compareOccurrence=r=>({total:r.length,passed:r.filter(x=>x.occurrencePass).length,baseline:r.filter(x=>x.pass).length,improved:r.filter(x=>!x.pass&&x.occurrencePass).length,regressed:r.filter(x=>x.pass&&!x.occurrencePass).length});
const summary={boundaryEvidence:{total:rows.length,previous:rows.filter(x=>x.boundaryPreviousPass).length,current:rows.filter(x=>x.pass).length,improved:rows.filter(x=>!x.boundaryPreviousPass&&x.pass).length,regressed:rows.filter(x=>x.boundaryPreviousPass&&!x.pass).length},dictionaryEvidence:{total:rows.length,previous:rows.filter(x=>x.previousPass).length,current:rows.filter(x=>x.pass).length,improved:rows.filter(x=>!x.previousPass&&x.pass).length,regressed:rows.filter(x=>x.previousPass&&!x.pass).length},occurrenceExperiment:{all:compareOccurrence(rows),unseen:compareOccurrence(unseen),holdout:compareOccurrence(holdout),enabled:false},frameExperiment:{passed:rows.filter(x=>x.framePass).length,unseenPassed:unseen.filter(x=>x.framePass).length,regressed:rows.filter(x=>x.candidatePass&&!x.framePass).length,improved:rows.filter(x=>!x.candidatePass&&x.framePass).length},oracle:oracleSummary(rows),unseenOracle:oracleSummary(unseen),unseen:unseenSummary,development:{total:development.length,passed:development.filter(x=>x.pass).length,candidatePassed:development.filter(x=>x.candidatePass).length},analyzer:analyzer.name,holdout:{total:holdout.length,passed:holdout.filter(x=>x.pass).length,candidatePassed:holdout.filter(x=>x.candidatePass).length,regressed:holdout.filter(x=>x.pass&&!x.candidatePass).length},changed:rows.filter(x=>x.candidate!==x.gloss).length,improved:rows.filter(x=>x.candidatePass&&!x.pass).length,regressed:rows.filter(x=>x.pass&&!x.candidatePass).length,total:rows.length,covered:rows.filter(x=>x.gloss).length,passed:rows.filter(x=>x.pass).length,errors:rows.filter(x=>x.error).length,baselinePassed:rows.filter(x=>x.baselinePass).length,candidatePassed:rows.filter(x=>x.candidatePass).length,metric:'dictionary selection with reference Chinese context and supplied gold lemma; not full annotation accuracy'};
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/sense.json',JSON.stringify({summary,rows},null,2));
console.log(JSON.stringify(summary));
for(const row of rows.filter(x=>!x.candidatePass||x.candidatePass!==x.pass))
 console.log(JSON.stringify({id:row.id,lemma:row.lemma,source:row.source,expected:row.acceptedContains,old:row.gloss,new:row.candidate,error:row.error}));
// Keep experimental ranking disabled unless coverage is complete and the
// candidate improves the same-case baseline without introducing regressions.
writeFileSync('public/sense-quality.json',JSON.stringify({ranker:'discriminative-v2',enabled:summary.errors===0&&summary.covered===summary.total&&summary.candidatePassed>summary.passed&&summary.regressed===0&&summary.holdout.candidatePassed>=summary.holdout.passed&&unseenSummary.total>=60&&unseenSummary.candidatePassed/unseenSummary.total>=0.95&&unseenSummary.regressed===0,summary},null,2));

// Separate live context from the reference. Gold is used only after prediction.
 // This is a repeated diagnostic set, never a blind or real-song accuracy claim.
 if(process.env.LIVE_TRANSLATION==='1')try{
  const mt=await translateLines(unseen.map(c=>c.source),{limit:unseen.length});
  const liveRows=unseen.map((c,i)=>{
   const raw=mt.rows[i]?.text||'',context=raw?convert(raw):'',p=prepared.get(c.id);
   if(!p)return {id:c.id,translated:!!context,error:'dictionary unavailable',baselinePass:false,occurrencePass:false};
   const old=dictionaryGloss(p.tr,convert,context);
   const previous=legacyDictionaryGloss(p.tr,convert,raw);
   const next=rankOccurrenceSenses(p.tr,p.core,c.lemma,c.source,convert,context,old,phraseEvidence,senseOptions,p.opts);
   const hit=x=>!!x&&c.acceptedContains.some(a=>x.includes(a));
   return {id:c.id,translated:!!context,baseline:old,previous,previousPass:hit(previous),occurrence:next.gloss,reason:next.reason,baselinePass:hit(old),occurrencePass:hit(next.gloss)};
  });
  const live={metric:'live MyMemory context with supplied lemma; repeated synthetic/educational diagnostic, not blind lyrics accuracy',provider:'MyMemory',total:liveRows.length,translated:liveRows.filter(r=>r.translated).length,failed:mt.failed,skipped:mt.skipped,previous:liveRows.filter(r=>r.previousPass).length,baseline:liveRows.filter(r=>r.baselinePass).length,occurrence:liveRows.filter(r=>r.occurrencePass).length,improved:liveRows.filter(r=>!r.baselinePass&&r.occurrencePass).length,regressed:liveRows.filter(r=>r.baselinePass&&!r.occurrencePass).length,enabled:false};
  const translatedRows=liveRows.filter(r=>r.translated);
  live.validCompleteRun=translatedRows.length===liveRows.length&&mt.failed===0&&mt.skipped===0;
  live.translatedOnly={total:translatedRows.length,previous:translatedRows.filter(r=>r.previousPass).length,baseline:translatedRows.filter(r=>r.baselinePass).length,occurrence:translatedRows.filter(r=>r.occurrencePass).length};
  live.fallbackOnly={total:liveRows.length-translatedRows.length,baseline:liveRows.filter(r=>!r.translated&&r.baselinePass).length,occurrence:liveRows.filter(r=>!r.translated&&r.occurrencePass).length};
  writeFileSync('benchmark/results/sense.json',JSON.stringify({summary,rows,live,liveRows},null,2));console.log(JSON.stringify({liveOccurrence:live}));
 }catch(error){console.warn('Live occurrence comparison unavailable:',String(error));}
