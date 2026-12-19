import test from 'node:test';
import assert from 'node:assert/strict';
import {applyGrammarGlosses} from '../src/grammar-gloss.js';
import {completeUnannotatedKorean,countKoreanCoverage} from '../src/coverage.js';
import {fillDictionaryGlosses,restoreDictionaryAnnotations} from '../src/krdict.js';
import {rerankDictionaryLines} from '../src/dictionary-evidence.js';
import {displayAnnotation} from '../src/contextual-meaning.js';

const token=(text,pos,start,end)=>({text,pos,start,end});
const native=text=>({text,type:'native',gloss:''});
const custom=text=>({...native(text),source:'custom',gloss:'自訂'});
const root={text:'약속',type:'hanja',source:'dictionary',gloss:'約束'};
const derived=[token('약속','NNG',0,2),token('하','XSV',2,3),token('었','EP',2,3),token('어','EF',3,4)];
const analyze=(stem=root)=>completeUnannotatedKorean(applyGrammarGlosses([stem,native('했'),native('어')],derived));
test('derived endings never acquire a second lexical reading or inflate missing counts',()=>{
 const parts=analyze();
 assert.equal(parts[0].derivedLemma,'약속하다');
 assert.equal(parts[1].source,'grammar');
 assert.equal(parts.map(p=>p.text).join(''),'약속했어');
 assert.deepEqual(countKoreanCoverage([parts]),{words:1,glossed:1,missing:0});
 assert.deepEqual(analyze(custom('약속'))[0],custom('약속'));
 assert.equal(analyze(custom('약속'))[1].source,'grammar');
});
test('derived labels follow the predicate POS and subtitle edits while retaining the Hanja stem',async()=>{
 const lines=[analyze()];
 const fetcher=async url=>({ok:true,json:async()=>url.includes('/core/')?
  {약속:[{p:'명사'}],약속하다:[{p:'형용사',s:[{}]},{p:'동사',s:[{}]}]}:
  {약속하다:[[['錯誤','錯誤詞性']],[['約定，約好','約定時間']]]}});
 await fillDictionaryGlosses(lines,{fetcher,converter:x=>x,contexts:[{text:'錯誤'}]});
 assert.equal(displayAnnotation(lines[0][0]),'約束 · 約定');
 const restored=restoreDictionaryAnnotations([analyze()],lines);
 const edited=rerankDictionaryLines(restored,[{text:'已經約好'}]);
 assert.equal(displayAnnotation(edited[0][0]),'約束 · 約好');
 assert.equal(edited[0][0].lemma,'약속하다');
});
test('a punctuation gap or unrelated lexical verb cannot trigger an auxiliary gloss',()=>{
 const tokens=[token('지','EC',0,1),token('말','VX',2,3),token('어','EF',2,3)];
 const parts=[native('지'),native(','),native('마')];
 assert.deepEqual(applyGrammarGlosses(parts,tokens),parts);
 const spaced=[native('지'),native(' '),custom('마')];
 assert.deepEqual(applyGrammarGlosses(spaced,tokens),spaced);
 tokens[1].pos='VV';
 assert.equal(applyGrammarGlosses([native('지'),native(' '),native('마')],tokens)[2].gloss,'');
});
test('the object contraction requires pronoun evidence and does not alter a day noun',()=>{
 const parts=[native('날')];
 assert.equal(applyGrammarGlosses(parts,[token('날','NNG',0,1)])[0].gloss,'');
 assert.equal(applyGrammarGlosses(parts,[token('나','NP',0,1),token('ᆯ','JKO',0,1)])[0].gloss,'我');
});
test('four, your and yes are distinguished with local grammatical evidence',()=>{
 const pair=(pos,next)=>applyGrammarGlosses([native('네'),native(' '),native('시')],[token('네',pos,0,1),token('시',next,2,3)]).map(p=>p.gloss);
 assert.deepEqual(pair('MM','NNB'),['四','','點']);
 assert.deepEqual(pair('MM','NNG'),['你的','','']);
 assert.deepEqual(pair('IC','NNG'),['','','']);
});

import {selectLineGlosses} from '../src/sense-selection.js';
test('a negative auxiliary retains its POS for full idiom matching',()=>{
 const parts=[native('눈에 넣어도 아프지 '),native('않'),native('아')];
 const offset=parts[0].text.length;
 const tokens=[token('지','EC',offset-2,offset-1),token('않','VX',offset,offset+1),token('아','EF',offset+1,offset+2)];
 const line=applyGrammarGlosses(parts,tokens);
 assert.equal(line[1].lexicalPos,'VX');
 assert.equal(line[1].gloss,'不');
 const last=selectLineGlosses([line])[0].at(-1);
 assert.equal(last.idiom.phrase,'눈에 넣어도 아프지 않다');
 assert.equal(last.idiom.show,true);
 assert.equal(analyze()[0].nominalRoot,'약속');
});
