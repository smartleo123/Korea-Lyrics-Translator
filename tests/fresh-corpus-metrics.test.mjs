import test from 'node:test';
import assert from 'node:assert/strict';
import {wilson,summarizeFresh} from '../benchmark/fresh-corpus-metrics.mjs';
test('uncertainty interval is bounded and empty samples are not perfect scores',()=>{
 assert.equal(wilson(0,0),null);
 const [l,h]=wilson(50,100);assert.ok(l<0.5&&h>0.5&&l>0&&h<1);
});
test('fresh KPI includes per-lemma macro score and disjoint partition counts',()=>{
 const rows=[{lemma:'눈',koreanOnlyPass:true,pass:true},{lemma:'눈',koreanOnlyPass:false,pass:true},{lemma:'말',koreanOnlyPass:true,pass:true}];
 const m=summarizeFresh(rows);
 assert.equal(m.all.total,3);assert.equal(m.all.uniqueLemmas,2);assert.equal(m.all.macroLemma,.75);
 assert.equal(Object.values(m.byLemmaPartition).reduce((s,r)=>s+r.total,0),3);
});
