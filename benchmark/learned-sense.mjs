import {readFileSync,writeFileSync} from 'node:fs';
import {splitLemma,trainRanker,evaluateRanker} from './rank-training.mjs';
import {FEATURE_NAMES} from '../src/learned-sense.js';
const input=JSON.parse(readFileSync('benchmark/results/external-sense.json','utf8'));
const rows=input.rows.filter(r=>Array.isArray(r.features)&&r.features.length>1&&r.features.some(c=>c.id===r.expectedId));
const split=Object.fromEntries(['train','validation','test'].map(k=>[k,rows.filter(r=>splitLemma(r.lemma)===k)]));
if(split.train.length<50||split.validation.length<20||split.test.length<20)throw Error('Insufficient disjoint weak-label examples');
// Fixed feature schema. Select regularization using validation, not test.
const trials=[.001,.01,.1].map(l2=>{const weights=trainRanker(split.train,{l2});return {l2,weights,validation:evaluateRanker(split.validation,weights)};});
trials.sort((a,b)=>b.validation.passed-a.validation.passed||b.l2-a.l2);
const chosen=trials[0];
const report={metric:'Korean-only weak-label sense-ID ranking, not human lyric accuracy',features:FEATURE_NAMES,weights:chosen.weights,l2:chosen.l2,train:evaluateRanker(split.train,chosen.weights),validation:chosen.validation,test:evaluateRanker(split.test,chosen.weights),trials:trials.map(({l2,validation})=>({l2,validation})),enabled:false,reason:'Experimental; no independent real-song semantic labels'};
writeFileSync('benchmark/results/learned-sense.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
