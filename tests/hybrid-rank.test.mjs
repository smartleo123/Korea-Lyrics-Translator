import test from 'node:test';
import assert from 'node:assert/strict';
import {correction,compareCorrection,evaluateCorrection} from '../benchmark/hybrid-rank.mjs';
const models={original:{weights:[1]},local:{weights:[1]}};
const row={koreanOnly:'甲',expectedId:'b',features:[{id:'a',labels:['甲'],features:[0]},{id:'b',labels:['乙'],features:[1]}],localFeatures:[{id:'a',features:[0]},{id:'b',features:[1]}]};
test('correction requires two agreeing confident models',()=>{
 assert.equal(correction(row,models,.5),'b');
 assert.equal(correction(row,models,2),'a');
 assert.equal(correction({...row,localFeatures:[{id:'a',features:[1]},{id:'b',features:[0]}]},models,0),'a');
});
test('threshold selection ignores fresh and test answers',()=>{
 const a=compareCorrection([row],[row],[row],models);
 const b=compareCorrection([row],[{...row,expectedId:'a'}],[{...row,expectedId:'a'}],models);
 assert.equal(a.threshold,b.threshold);
 assert.equal(a.fresh.improved,1);assert.equal(b.fresh.regressed,1);
});
test('no-op remains available when correction harms validation',()=>{
 const bad={...row,expectedId:'a'};
 const report=compareCorrection([bad],[row],[row],models);
 assert.equal(report.threshold,null);assert.equal(report.fresh.changed,0);
});
