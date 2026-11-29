import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {translateLines} from '../src/line-translation.js';
import {evaluateTranslation} from './translation-evaluation.js';
const dataset=JSON.parse(readFileSync(new URL('./translation-cases.json',import.meta.url),'utf8'));
const result=await translateLines(dataset.cases.map(c=>c.source),{limit:dataset.cases.length});
const predictions=Object.fromEntries(dataset.cases.map((c,i)=>[c.id,result.rows[i]?.text||'']));
const report=evaluateTranslation(dataset,predictions);
const summary={provider:'MyMemory live',total:report.total,attempted:report.attempted,keywordCoverage:report.keywordCoverage,forbiddenRate:report.forbiddenRate,failed:result.failed,skipped:result.skipped,allCaseKeywordHitRate:report.cases.filter(c=>c.keywordCoverage).length/report.total};
mkdirSync('benchmark/results',{recursive:true});writeFileSync('benchmark/results/live-translation.json',JSON.stringify({summary,cases:report.cases},null,2));console.log(JSON.stringify(summary));
