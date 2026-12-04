import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseExpandedSense as choose} from '../benchmark/expanded-sense-rank.mjs';
test('unique explicit label with matching POS can replace an unanchored primary',()=>{
 assert.equal(choose(['距離'],[{label:'街道',pos:'noun',source:'zh-t'}],'街道上','距離','NNG').gloss,'街道');
});
test('unrelated POS, competing synonyms, protected primary and punctuation boundaries',()=>{
 const r=[{label:'街道',pos:'noun',source:'zh-t'},{label:'道路',pos:'noun',source:'en'}];
 assert.equal(choose(['距離'],r,'街道與道路','距離','VV').gloss,'距離');
 assert.equal(choose(['距離'],r,'街道與道路','距離','NNG').gloss,'距離');
 assert.equal(choose(['距離'],r,'街道距離','距離','NNG').gloss,'距離');
 assert.equal(choose(['距離'],r,'街，道','距離','NNG').gloss,'距離');
});
