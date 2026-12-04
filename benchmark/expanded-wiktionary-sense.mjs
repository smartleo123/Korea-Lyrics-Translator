import {readFileSync,writeFileSync} from 'node:fs';
import {dictionaryGloss,dictionaryShard,keyForLemma,getDictionaryConverter} from '../src/krdict.js';
import {collectDictionaryOptions} from '../src/dictionary-evidence.js';
import {chooseExpandedSense} from './expanded-sense-rank.mjs';
import {Garu} from 'garu-ko';
const garu=await Garu.load();
const first=JSON.parse(readFileSync('benchmark/results/wiktionary-index.json','utf8'));
const extra=JSON.parse(readFileSync('benchmark/results/wiktionary-expanded.json','utf8'));
const cases=['sense-cases.json','sense-holdout.json','sense-unseen.json'].flatMap(f=>JSON.parse(readFileSync(new URL(f,import.meta.url),'utf8')));
const convert=await getDictionaryConverter(),rows=[];
for(const c of cases){
 const hit=x=>!!x&&c.acceptedContains.some(a=>x.includes(a));
 let old='',next='',previous='',primary=[],firstRows=[],extraRows=[],reason='',error=false;
 try{
  const data=(await dictionaryShard(keyForLemma(c.lemma)))?.[c.lemma];
  primary=[...new Set(collectDictionaryOptions(data,convert).map(r=>r.label))];
  firstRows=(first.words[c.lemma]||[]).map(r=>({...r,label:convert(r.label),source:'ko'}));
  extraRows=(extra.words[c.lemma]||[]).map(r=>({...r,label:convert(r.label)}));
  const context=convert(c.reference);
  old=dictionaryGloss(data,convert,context);
  const literal=l=>l.length>=2&&context.split(/[\p{P}\p{S}\r\n]+/u).some(s=>s.includes(l));
  const alternatives=[...new Set(firstRows.map(r=>r.label))].filter(l=>!primary.includes(l)&&literal(l));
  previous=!literal(old)&&alternatives.length===1?alternatives[0]:old;
  const tokens=garu.analyze(c.source).tokens;
  const matches=tokens.filter(t=>/^(VV|VA)$/.test(t.pos)?t.text+'다'===c.lemma:t.text===c.lemma);
  const pos=matches.length===1?matches[0].pos:undefined;
  const result=chooseExpandedSense(primary,[...firstRows,...extraRows],context,old,pos);
  next=result.gloss;reason=result.reason;
 }catch{error=true;}
 const all=[...firstRows,...extraRows];
 rows.push({id:c.id,split:c.split,primaryOracle:primary.some(hit),previousOracle:[...primary,...firstRows.map(r=>r.label)].some(hit),expandedOracle:[...primary,...all.map(r=>r.label)].some(hit),sourceOracle:Object.fromEntries(['ko','en','zh-s','zh-t'].map(s=>[s,all.some(r=>r.source===s&&hit(r.label))])),oldPass:hit(old),previousPass:hit(previous),newPass:hit(next),reason,error});
}
const summarize=rs=>({total:rs.length,primaryOracle:rs.filter(r=>r.primaryOracle).length,previousOracle:rs.filter(r=>r.previousOracle).length,expandedOracle:rs.filter(r=>r.expandedOracle).length,baseline:rs.filter(r=>r.oldPass).length,previous:rs.filter(r=>r.previousPass).length,candidate:rs.filter(r=>r.newPass).length,improved:rs.filter(r=>!r.oldPass&&r.newPass).length,regressed:rs.filter(r=>r.oldPass&&!r.newPass).length,errors:rs.filter(r=>r.error).length,sourceOracle:Object.fromEntries(['ko','en','zh-s','zh-t'].map(s=>[s,rs.filter(r=>r.sourceOracle[s]).length]))});
const summary={metric:'repeated keyword diagnostic, gold lemma and reference context; not real-song accuracy',sources:extra.metadata,all:summarize(rows),unseen:summarize(rows.filter(r=>r.split==='unseen-lemma')),enabled:false};
writeFileSync('benchmark/results/expanded-wiktionary-comparison.json',JSON.stringify({summary,rows},null,2));
console.log(JSON.stringify(summary));
