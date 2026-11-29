import {readFileSync,writeFileSync} from 'node:fs';
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {dictionaryShard,dictionaryGloss,keyForLemma,getDictionaryConverter,DICTIONARY_BASE} from '../src/krdict.js';
import {rankKoreanSenses,validSense} from '../src/korean-sense.js';
import {senseOptions,phraseEvidence} from '../src/sense-selection.js';
import {buildRankCandidates} from '../src/learned-sense.js';
const pairs=JSON.parse(readFileSync('benchmark/results/tatoeba-pairs.json','utf8'));
const excluded=new Set(['sense-cases.json','sense-holdout.json','sense-unseen.json'].flatMap(f=>JSON.parse(readFileSync(new URL(f,import.meta.url),'utf8')).map(x=>x.lemma)));
const analyzer=await loadBenchmarkAnalyzer(),convert=await getDictionaryConverter();
const cache=new Map(),rows=[],counts=new Map();let considered=0,errors=0,ambiguous=0,unscorable=0;
async function shard(key,baseUrl){
 const id=baseUrl+key;if(!cache.has(id))cache.set(id,dictionaryShard(key,{baseUrl}).catch(()=>null));
 return cache.get(id);
}
for(const pair of pairs){
 if(rows.length>=500)break;
 const tokens=analyzer.analyze(pair.source);
 for(const token of tokens){
  if(!/^(NNG|VV|VA|MAG)$/.test(token.pos)||!/^[가-힣]+$/.test(token.text))continue;
  const lemma=/^(VV|VA)$/.test(token.pos)?token.text+'다':token.text;
  if(excluded.has(lemma)||(counts.get(lemma)||0)>=5)continue;
  considered++;
  const key=keyForLemma(lemma),tr=(await shard(key,DICTIONARY_BASE))?.[lemma];
  if(!Array.isArray(tr)){continue;}
  const groups=tr.flatMap((g,i)=>Array.isArray(g)?g.map((s,j)=>({id:i+':'+j,labels:senseOptions(s?.[0]).map(convert).filter(validSense)})):[]);
  if(groups.filter(g=>g.labels.length).length<2)continue;
  ambiguous++;
  const ref=convert(pair.reference);
  // Silver label only: exactly one dictionary sense has a literal >=2-char
  // match in independent Chinese reference. No inference from candidate output.
  const matches=groups.filter(g=>g.labels.some(l=>l.length>=2&&ref.includes(l)));
  if(matches.length!==1){unscorable++;continue;}
  const expected=matches[0].labels;
  const core=(await shard(key,DICTIONARY_BASE.replace('/tr/zh/','/core/')))?.[lemma];
  if(!core){errors++;continue;}
  const old=dictionaryGloss(tr,convert,ref);
  const options={pos:token.pos,roots:tokens.filter(t=>/^(NNG|VV|VA|MAG)$/.test(t.pos)).map(t=>t.text)};
  const candidate=rankKoreanSenses(tr,core,lemma,pair.source,convert,ref,old,phraseEvidence,senseOptions,options);
  const koreanOnly=rankKoreanSenses(tr,core,lemma,pair.source,convert,'',dictionaryGloss(tr,convert,''),phraseEvidence,senseOptions,options);
  const features=buildRankCandidates(tr,core,lemma,pair.source,convert,options);
  rows.push({...pair,lemma,expected,expectedId:matches[0].id,features,old,candidate,koreanOnly,pass:expected.includes(old),candidatePass:expected.includes(candidate),koreanOnlyPass:expected.includes(koreanOnly)});
  counts.set(lemma,(counts.get(lemma)||0)+1);break;
 }
}
const summary={metric:'silver reference-attested sense recovery; selection bias; not independent human WSD accuracy',analyzer:analyzer.name,pairs:pairs.length,considered,ambiguous,unscorable,errors,total:rows.length,uniqueLemmas:counts.size,passed:rows.filter(r=>r.pass).length,candidatePassed:rows.filter(r=>r.candidatePass).length,koreanOnlyPassed:rows.filter(r=>r.koreanOnlyPass).length};
writeFileSync('benchmark/results/external-sense.json',JSON.stringify({summary,rows},null,2));console.log(JSON.stringify(summary));
