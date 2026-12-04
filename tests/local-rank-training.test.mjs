import test from 'node:test';
import assert from 'node:assert/strict';
import {train,predict,compareModels} from '../benchmark/local-rank-training.mjs';
test('learned ranking uses features rather than hardcoded answers',()=>{
 const features=[{id:'a',features:[1,0]},{id:'b',features:[0,1]}];
 const w=train([{lemma:'x',features,expectedId:'b'},{lemma:'y',features,expectedId:'b'}]);
 assert.equal(predict(features,w),'b');
 assert.equal(predict([{id:'new',features:[0,1]},{id:'other',features:[1,0]}],w),'new');
});
test('fresh lemma overlap fails before training',()=>{
 assert.throws(()=>compareModels([{lemma:'눈'}],[{lemma:'눈'}]),/leakage/);
});
