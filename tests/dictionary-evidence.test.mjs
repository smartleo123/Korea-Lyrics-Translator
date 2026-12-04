import test from 'node:test';
import assert from 'node:assert/strict';
import {dictionaryGloss,legacyDictionaryGloss,fillDictionaryGlosses,restoreDictionaryAnnotations} from '../src/krdict.js';
import {collectDictionaryOptions,rerankDictionaryLines} from '../src/dictionary-evidence.js';
const tr=[[['眼睛','視覺器官']],[['雪','冰晶']]];
const convert=s=>s.replaceAll('眼睛','眼睛').replaceAll('视','視').replaceAll('觉','覺').replaceAll('雪花','雪花').replaceAll('离','離');
test('normalizes Chinese context as well as dictionary labels',()=>{
 const values=[[['距離','遠近']],[['離開','走掉']]];
 assert.equal(dictionaryGloss(values,convert,'他离开了'.replace('开','開')),'離開');
 assert.equal(legacyDictionaryGloss(values,convert,'他离開了'),'距離');
});
test('duplicate labels keep distinct definitions and exact duplicate rows are collapsed',()=>{
 const values=[[['甲','甲義']],[['乙','乙義']],[['乙','特殊語意']],[['乙','特殊語意']]];
 assert.equal(collectDictionaryOptions(values).length,3);
 assert.equal(dictionaryGloss(values,x=>x,'特殊語意'),'乙');
});
test('editing a subtitle can reselect the full attested dictionary sense without a network request',async()=>{
 const lines=[[{text:'눈',type:'native',gloss:''}]];
 await fillDictionaryGlosses(lines,{baseUrl:'https://edit-sense.test/',fetcher:async()=>({ok:true,json:async()=>({'눈':tr})}),converter:convert,contexts:[{text:'閉上眼睛'}]});
 assert.equal(lines[0][0].gloss,'眼睛');
 const next=rerankDictionaryLines(lines,[{text:'白雪落下'}]);
 assert.equal(next[0][0].gloss,'雪');
 assert.equal(rerankDictionaryLines(next,[{text:'閉上眼睛'}])[0][0].gloss,'眼睛');
});
test('retains candidate evidence when generic prior initially wins; custom remains untouched',async()=>{
 const lines=[[{text:'눈',type:'native',gloss:'眼睛',source:'lexicon'}]];
 await fillDictionaryGlosses(lines,{baseUrl:'https://edit-prior.test/',fetcher:async()=>({ok:true,json:async()=>({'눈':tr})}),converter:convert,contexts:[{text:'望向遠方'}]});
 assert.equal(lines[0][0].gloss,'眼睛');
 assert.equal(rerankDictionaryLines(lines,[{text:'白雪'}])[0][0].gloss,'雪');
 assert.equal(rerankDictionaryLines([[{...lines[0][0],source:'custom'}]],[{text:'白雪'}])[0][0].gloss,'眼睛');
});
test('local word edit restoration retains candidates for later subtitle correction',async()=>{
 const previous=[[{text:'눈',type:'native',gloss:''}]];
 await fillDictionaryGlosses(previous,{baseUrl:'https://edit-restore.test/',fetcher:async()=>({ok:true,json:async()=>({'눈':tr})}),converter:convert,contexts:[{text:'閉上眼睛'}]});
 const next=[[{text:'눈',type:'native',gloss:''}]];
 restoreDictionaryAnnotations(next,previous);
 assert.equal(rerankDictionaryLines(next,[{text:'白雪'}])[0][0].gloss,'雪');
});

test('generic prior candidates survive a local edit and use the corrected subtitle',async()=>{
 const previous=[[{text:'눈',type:'native',gloss:'眼睛',source:'lexicon'}]];
 await fillDictionaryGlosses(previous,{baseUrl:'https://edit-prior-restore.test/',fetcher:async()=>({ok:true,json:async()=>({'눈':tr})}),converter:convert,contexts:[{text:'望向遠方'}]});
 const next=[[{text:'눈',type:'native',gloss:'眼睛',source:'lexicon'}]];
 restoreDictionaryAnnotations(next,previous);
 assert.equal(rerankDictionaryLines(next,[{text:'白雪'}])[0][0].gloss,'雪');
});

test('the best individual prior synonym competes against a dictionary label',async()=>{
 const lines=[[{text:'눈',type:'native',gloss:'眼睛／雪',source:'lexicon',lemma:'눈'}]];
 await fillDictionaryGlosses(lines,{baseUrl:'https://prior-synonyms.test/',fetcher:async()=>({ok:true,json:async()=>({'눈':[[['眼','視覺']]]})}),converter:x=>x,contexts:[{text:'閉上眼睛'}]});
 assert.equal(lines[0][0].gloss,'眼睛／雪');
 assert.equal(lines[0][0].source,'lexicon');
});
test('a one-label dictionary entry remains available for later subtitle edits',async()=>{
 const lines=[[{text:'눈',type:'native',gloss:'眼睛',source:'lexicon'}]];
 await fillDictionaryGlosses(lines,{baseUrl:'https://single-option-edit.test/',fetcher:async()=>({ok:true,json:async()=>({'눈':[[['雪','冰晶']]]})}),converter:x=>x,contexts:[{text:'閉上眼睛'}]});
 assert.equal(lines[0][0].gloss,'眼睛');
 assert.equal(rerankDictionaryLines(lines,[{text:'白雪'}])[0][0].gloss,'雪');
});
test('an attested lemma with a retained prior cannot be replaced by an unrelated surface homograph',async()=>{
 const lines=[[{text:'밀어',type:'native',gloss:'推',source:'lexicon',lemma:'밀다'}]];
 await fillDictionaryGlosses(lines,{baseUrl:'https://lemma-priority.test/',fetcher:async()=>({ok:true,json:async()=>({'밀다':[[['推','施力']]],'밀어':[[['蜜語','甜言蜜語']]]})}),converter:x=>x,contexts:[{text:'推開那些甜言蜜語'}]});
 assert.equal(lines[0][0].gloss,'推');
 assert.equal(lines[0][0].lemma,'밀다');
});
