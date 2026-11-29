import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeKiwiTokens,scoreMorphology} from '../src/kiwi-adapter.js';
import {readFileSync} from 'node:fs';
test('UTF-16 offsets normalize to code points without changing source',()=>{
 assert.deepEqual(normalizeKiwiTokens('😀가',[{str:'가',tag:'VV-I',position:2,length:1}]),[{text:'가',pos:'VV',start:1,end:2}]);
});
test('benchmark cases are unique and count failures without fabricating accuracy',()=>{
 const cases=JSON.parse(readFileSync(new URL('../benchmark/morphology-cases.json',import.meta.url)));
 assert.equal(cases.length,178);
 assert.equal(new Set(cases.map(x=>x.source)).size,178);
 assert.equal(scoreMorphology(cases,()=>[]).passed,0);
});
