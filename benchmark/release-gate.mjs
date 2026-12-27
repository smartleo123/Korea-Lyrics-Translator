import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';

const json=path=>JSON.parse(readFileSync(path,'utf8'));
const baseline=json('benchmark/release-baseline.json');
for(const [name,expected] of Object.entries(baseline.files)){
 const digest=createHash('sha256').update(readFileSync('benchmark/'+name)).digest('hex');
 assert.equal(digest,expected,'Review dataset version before changing '+name);
}
const {rows,summary}=json('benchmark/results/sense.json');
const annotation=json('benchmark/results/annotation.json').summary;
const morphology=json('benchmark/results/morphology.json').summary;
const previous=new Set(baseline.correct);
const ids=new Set(rows.map(row=>row.id));
assert.equal(ids.size,188);
assert.equal(rows.length,188);
assert.equal(summary.errors,0);
assert.equal(summary.covered,188);
const regressions=rows.filter(row=>previous.has(row.id)&&!row.pass).map(row=>row.id);
const gains=rows.filter(row=>!previous.has(row.id)&&row.pass).map(row=>row.id);
const n=rows.length,p=summary.passed/n,z=1.959963984540054;
const center=(p+z*z/(2*n))/(1+z*z/n);
const margin=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/(1+z*z/n);
// Exact two-sided McNemar test for paired binary decisions on this fixed panel.
const discordant=gains.length+regressions.length;
let term=2**(-discordant),tail=term;
for(let k=1;k<=Math.min(gains.length,regressions.length);k++){
 term*= (discordant-k+1)/k;
 tail+=term;
}
// A small fixed regression panel for every deployment. The fresh XML
// evaluations are run separately and never fed into the released index.
execFileSync(process.execPath,['benchmark/hanja.mjs','--lines'],{stdio:'inherit'});
const hanja=json('benchmark/results/hanja-lines-metrics.json');
const h=hanja.all.after;
assert.equal(h.count,80);
assert.equal(h.gold,54);
assert.ok(h.hits>=43&&h.precision===1&&h.falsePositive===0,'Hanja spelling or native controls regressed');
// The transfer lines are now regression cases. Future evaluations must
// use a different frozen panel when estimating generalization.
execFileSync(process.execPath,['benchmark/hanja.mjs','--lines-transfer'],{stdio:'inherit'});
const transfer=json('benchmark/results/hanja-lines-transfer-metrics.json');
const t=transfer.all.after;
assert.equal(t.count,76);
assert.equal(t.gold,48);
assert.ok(t.hits>=42&&t.claims===t.hits&&t.falsePositive===0,'Transfer lines regressed');
execFileSync(process.execPath,['benchmark/hanja.mjs','--lines-contrast'],{stdio:'inherit'});
const contrast=json('benchmark/results/hanja-lines-contrast-metrics.json');
const c=contrast.all.after;
assert.equal(c.count,72);
assert.equal(c.gold,49);
assert.ok(c.hits>=41&&c.claims-c.hits<=1&&c.falsePositive===0,'Contrast lines regressed');
const report={hanja,transfer,contrast,revision:process.env.GITHUB_SHA||null,baseline:baseline.revision,
 exposure:baseline.exposure,passed:summary.passed,total:n,wilson95:[center-margin,center+margin],
 gains,regressions,mcnemarP:Math.min(1,2*tail),annotation,morphology,
 misses:rows.filter(row=>!row.pass).map(row=>({id:row.id,category:row.oracle?'ranking':row.definitionOracle?'definition-only':'label-absent'}))};
writeFileSync('benchmark/results/release.json',JSON.stringify(report,null,2));
assert.deepEqual(regressions,[]);
for(const id of ["h21","unseen-21-1"])assert.ok(rows.some(row=>row.id===id&&row.pass),id);
assert.ok(summary.passed>=179);
assert.ok(summary.unseen.passed>=55);
const pipeline=json('benchmark/results/pipeline-coverage.json').summary;
assert.equal(pipeline.total,188);
assert.ok(pipeline.located>=185);
assert.ok(pipeline.passed>=176);
assert.equal(annotation.total,32);
assert.equal(annotation.preserved,annotation.total);
assert.equal(annotation.passed,32);
assert.equal(morphology?.kiwi.total,178);
assert.ok(morphology.kiwi.passed>=168);
console.log(JSON.stringify({passed:report.passed,total:n,wilson95:report.wilson95,gains,regressions,mcnemarP:report.mcnemarP}));
