import test from 'node:test';
import assert from 'node:assert/strict';
import {contextSenses,contextualGloss} from '../src/context-ranker.js';
import {fillDictionaryGlosses} from '../src/krdict.js';
import {rerankDictionaryLines} from '../src/dictionary-evidence.js';

const tr=[[['蘋果','水果']],[['道歉，歉意','承認錯誤']]];
const core=[
 {i:1,s:[{d:'과일',ex:['아침에 과일을 먹다.']}]},
 {i:2,s:[{d:'잘못을 인정하는 일',ex:['친구에게 잘못을 인정했다.']}]}
];
const senses=contextSenses(core,tr,x=>x);
test('a repeated Korean cue can disambiguate without an external translation',()=>{
 assert.equal(contextualGloss(senses,'사과','잘못을 사과','','蘋果'),'道歉');
 assert.equal(contextualGloss(senses,'사과','친구에게 사과','','蘋果'),'蘋果');
 assert.equal(contextualGloss(senses,'사과','잘못을 사과','紅蘋果','蘋果'),'蘋果');
});
test('one shared character requires distinct synonyms and a unique sense',()=>{
 assert.equal(contextualGloss(senses,'사과','사과','很抱歉','蘋果'),'道歉');
 const extra={labels:['致歉'],examples:[]};
 assert.equal(contextualGloss([...senses,extra],'사과','사과','很抱歉','蘋果'),'蘋果');
 const repeated={labels:['歉意','歉意'],examples:[]};
 assert.equal(contextualGloss([senses[0],repeated],'사과','사과','很抱歉','蘋果'),'蘋果');
});
test('incompatible shard layouts preserve the old selection',()=>{
 assert.deepEqual(contextSenses(core.slice(1),tr,x=>x),[]);
 assert.deepEqual(contextSenses(core,[tr[0],[]],x=>x),[]);
});
test('normal lookup and edited subtitles use identical evidence and skip custom tokens',async()=>{
 const lines=[[{text:'사과',type:'native',gloss:''}],[{text:'사과',type:'native',source:'custom',gloss:'私人'}]];
 const fetcher=async url=>({ok:true,json:async()=>({'사과':url.includes('/core/')?core:tr})});
 await fillDictionaryGlosses(lines,{fetcher,converter:x=>x,contexts:[{text:'很抱歉'}]});
 assert.equal(lines[0][0].gloss,'道歉');
 const updated=rerankDictionaryLines(lines,[{text:'蘋果'}]);
 assert.equal(updated[0][0].gloss,'蘋果');
 const restored=rerankDictionaryLines(updated,[{text:'很抱歉'}]);
 assert.equal(restored[0][0].gloss,'道歉');
 assert.equal(restored[1][0].gloss,'私人');
});

test('Hanja needs a distinct competing noun entry and retains the spelling when evidence conflicts',async()=>{
 const dictionary=[[['地圖','']],[['指導','']]];
 const entries=[{i:7,p:'명사',s:[{}]},{i:8,p:'명사',s:[{}]}];
 const fetcher=async url=>({ok:true,json:async()=>({'지도':url.includes('/core/')?entries:dictionary})});
 const original={text:'지도',type:'hanja',gloss:'地圖',source:'dictionary'};
 const lines=[[{...original}]];
 await fillDictionaryGlosses(lines,{fetcher,converter:x=>x,contexts:[{text:'請多指導'}]});
 assert.equal(lines[0][0].type,'ambiguous');
 assert.equal(lines[0][0].gloss,'指導');
 const next=rerankDictionaryLines(lines,[{text:'指導我們看地圖'}]);
 assert.equal(next[0][0].type,'hanja');
 assert.equal(next[0][0].gloss,'地圖');
});
