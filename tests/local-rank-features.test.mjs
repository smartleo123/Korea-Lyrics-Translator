import test from 'node:test';
import assert from 'node:assert/strict';
import {addLocalFeatures,localObject,LOCAL_FEATURE_NAMES} from '../benchmark/local-rank-features.mjs';
const candidates=[{id:'0:0',features:[1,0,0,0,0,0,0]},{id:'0:1',features:[.5,0,0,0,0,0,0]}];
const core=[{s:[{d:'사과를 먹다',ex:['사과를 먹다'],ptn:'1이 2를'},{d:'소리를 듣다',ex:['소리를 듣다']}]}];
const tokens=[{text:'사과',pos:'NNG',start:0,end:2},{text:'를',pos:'JKO',start:2,end:3},{text:'먹',pos:'VV',start:4,end:5},{text:'고',pos:'EC',start:5,end:6},{text:'소리',pos:'NNG',start:7,end:9}];
test('local evidence ignores unrelated later clauses and captures object',()=>{
 const rows=addLocalFeatures(candidates,core,'먹다','사과를 먹고 소리',tokens,tokens[2]);
 assert.equal(localObject(tokens,tokens[2]),'사과');
 assert.equal(rows[0].features.length,LOCAL_FEATURE_NAMES.length);
 assert.ok(rows[0].features[7]>rows[1].features[7]);
 assert.equal(rows[0].features[10],1);assert.equal(rows[1].features[10],0);
});
test('unresolved target or missing object cannot invent contextual features',()=>{
 const rows=addLocalFeatures(candidates,core,'먹다','',[],null);
 assert.deepEqual(rows[0].features.slice(7),[0,0,0,0,0]);
 assert.equal(localObject(tokens,{text:'소리',pos:'NNG',start:7,end:9}),'');
});
