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

import {analyzeKiwiLine} from '../src/kiwi-adapter.js';
test('a competing parse can open an unquoted clause without rewriting adjacent tokens',()=>{
 const tok=(str,tag,position)=>({str,tag,position,length:str.length});
 const first=[tok('높이 나는 새','NNP',0),tok('를','JKO',7)];
 const alt=[tok('높이','MAG',0),tok('나','VV',3),tok('는','ETM',4),tok('새','NNG',6),tok('를','JX',7)];
 const parse=score=>analyzeKiwiLine({tokenize:()=>first,analyzeTopN:()=>[{score:0,tokens:first},{score,tokens:alt}]},'높이 나는 새를');
 assert.deepEqual(parse(-0.8).map(t=>t.pos),['MAG','VV','ETM','NNG','JKO']);
 assert.deepEqual(parse(-4).map(t=>t.pos),['NNP','JKO']);
 const shifted=t=>({...t,position:t.position+1});
 const kiwi={tokenize:()=>first.map(shifted),analyzeTopN:()=>[{score:0},{score:-0.5,tokens:alt.map(shifted)}]};
 assert.equal(analyzeKiwiLine(kiwi,'「높이 나는 새를」')[0].pos,'NNP');
});
