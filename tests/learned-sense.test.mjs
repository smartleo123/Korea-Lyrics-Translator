import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRankCandidates,rankByWeights,FEATURE_NAMES} from '../src/learned-sense.js';
import {splitLemma,trainRanker,evaluateRanker} from '../benchmark/rank-training.mjs';
test('features do not depend on gold Chinese and mismatched dictionaries fail closed',()=>{
 const tr=[[['雪','冰晶']],[['眼睛','器官']]];
 const core=[{p:'명사',s:[{d:'하늘에서 내린다',ex:['눈이 온다']}]},{p:'명사',s:[{d:'시각 기관',ex:['눈을 감고 잔다']}]}];
 const c=buildRankCandidates(tr,core,'눈','눈을 감고 잔다',x=>x,{pos:'NNG',roots:['눈','감','자']});
 assert.equal(c.length,2);assert.equal(c[0].features.length,FEATURE_NAMES.length);
 assert.ok(c[1].features[3]>c[0].features[3]);
 assert.deepEqual(buildRankCandidates(tr,core.slice(0,1),'눈','눈을 감고 잔다',x=>x),[]);
});
test('listwise learning selects generalizable feature and deterministic lemma partition',()=>{
 const row={lemma:'a',expectedId:'b',features:[{id:'a',features:[1,0,0,0,0,0,0]},{id:'b',features:[0,1,0,0,0,0,0]}]};
 const w=trainRanker(Array(10).fill(row));
 assert.equal(rankByWeights(row.features,w).id,'b');
 assert.equal(evaluateRanker([row],w).passed,1);
 assert.equal(splitLemma('눈'),splitLemma('눈'));
});
