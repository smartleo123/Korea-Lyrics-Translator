// Secondary dictionary oracle and conservative ranker. No production changes.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dictionaryGloss,dictionaryShard,keyForLemma,getDictionaryConverter} from '../src/krdict.js';
import {collectDictionaryOptions} from '../src/dictionary-evidence.js';
const input=JSON.parse(readFileSync('benchmark/results/wiktionary-index.json','utf8'));
const cases=['sense-cases.json','sense-holdout.json','sense-unseen.json'].flatMap(f=>JSON.parse(readFileSync(new URL(f,import.meta.url),'utf8')));
const convert=await getDictionaryConverter();
const rows=[];
const literal=(label,ctx)=>label.length>=2&&ctx.split(/[\p{P}\p{S}\r\n]+/u).some(s=>s.includes(label));
for(const c of cases){
 let primary=[],secondary=[],old='',next='',error=false;
 try{
  const data=(await dictionaryShard(keyForLemma(c.lemma)))?.[c.lemma];
  primary=[...new Set(collectDictionaryOptions(data,convert).map(x=>x.label))];
  secondary=[...new Set((input.words[c.lemma]||[]).map(x=>convert(x.label)))];
  old=dictionaryGloss(data,convert,c.reference);
  next=old;
  const context=convert(c.reference);
  // No override of a primary label with an exact multi-character match.
  // No guessing among multiple secondary candidates. Never use gold to rank.
  const alternatives=secondary.filter(x=>!primary.includes(x)&&literal(x,context));
  if(!literal(old,context)&&alternatives.length===1)next=alternatives[0];
 }catch{error=true;}
 const hit=x=>!!x&&c.acceptedContains.some(s=>x.includes(s));
 rows.push({id:c.id,split:c.split,primaryOracle:primary.some(hit),combinedOracle:[...primary,...secondary].some(hit),secondaryPresent:secondary.length>0,oldPass:hit(old),newPass:hit(next),changed:old!==next,error});
}
const summarize=rs=>({total:rs.length,primaryOracle:rs.filter(x=>x.primaryOracle).length,combinedOracle:rs.filter(x=>x.combinedOracle).length,secondaryPresent:rs.filter(x=>x.secondaryPresent).length,baseline:rs.filter(x=>x.oldPass).length,candidate:rs.filter(x=>x.newPass).length,improved:rs.filter(x=>!x.oldPass&&x.newPass).length,regressed:rs.filter(x=>x.oldPass&&!x.newPass).length,errors:rs.filter(x=>x.error).length});
const summary={metric:'keyword diagnostic with gold lemma and reference Chinese; not blind or real lyric accuracy',source:input.metadata,all:summarize(rows),unseen:summarize(rows.filter(x=>x.split==='unseen-lemma')),enabled:false};
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/wiktionary-comparison.json',JSON.stringify({summary,rows},null,2));
console.log(JSON.stringify(summary));
