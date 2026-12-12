import test from 'node:test';
import assert from 'node:assert/strict';
import {secondaryGloss} from '../src/secondary-gloss.js';
import {exampleFeatures,exampleWeights,learnedExampleGloss} from '../src/example-features.js';

test('only a unique, continuous translation with matching part of speech qualifies',()=>{
 assert.equal(secondaryGloss('열다','VV','打開窗戶','開'),'打開');
 for(const pos of ['NNG',undefined,'VA'])assert.equal(secondaryGloss('열다',pos,'打開窗戶','開'),'');
 assert.equal(secondaryGloss('열다','VV','打，開窗戶','開'),'');
 assert.equal(secondaryGloss('밤','NNG','夜晚吃栗子','夜'),'');
 assert.equal(secondaryGloss('밤','NNG','吃栗子','夜'),'栗子');
 assert.equal(secondaryGloss('밤','NNG','深夜吃栗子','夜'),'');
 assert.equal(secondaryGloss('열다','VV','打開門','開門'),'');
});

const source='배를 타고 바다로 나간다';
const ship={id:1,definition:'바다로 나가다',examples:['배를 타고 바다로 간다'],labels:['船']};
const pear={id:2,definition:'과일',examples:['맛있는 배를 먹는다'],labels:['梨']};
test('example features are independent of label, sense ID and candidate order',()=>{
 const rows=exampleFeatures([ship,pear],'배',source);
 assert.equal(rows[0].features.length,exampleWeights.length);
 assert.deepEqual(rows[0].features,exampleFeatures([{...ship,id:7,labels:['小船']}],'배',source)[0].features);
 for(const senses of [[ship,pear],[pear,ship]])assert.equal(learnedExampleGloss(senses,'배',source,'梨'),'船');
});
test('ties, shared labels and missing contexts retain the existing translation',()=>{
 assert.equal(learnedExampleGloss([ship,{...ship,id:2,labels:['梨']}],'배',source,'梨'),'梨');
 assert.equal(learnedExampleGloss([ship,{...pear,labels:['船','梨']}],'배',source,'梨'),'梨');
 assert.equal(learnedExampleGloss([ship,pear],'배','','梨'),'梨');
});
