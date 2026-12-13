import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeVectors,decodeAliases,loadSemantics,synonymDecision,vectorDecision} from '../src/semantic-model.js';
import {selectLineGlosses} from '../src/sense-selection.js';
import {displayAnnotation} from '../src/contextual-meaning.js';

const revision='fixture';
const row=(a,b)=>[a,b,...Array(94).fill(0)];
const model={revision,dim:96,words:['선수','경기','영화'],data:Buffer.from([...row(120,-42),...row(127,0),...row(0,127)]).toString('base64')};
const vectors=decodeVectors(model,revision);
const bank={revision,pairs:[['명사','教練','教頭',['다른말']],['명사','教頭','老師',[]],['동사','導演','安排',[]]]};
const aliases=decodeAliases(bank,revision);
const senses=[
 {id:'film',pos:'명사',labels:['導演'],definition:'영화',examples:[]},
 {id:'sports',pos:'명사',labels:['教練'],definition:'경기',examples:[]}
];
const evidence={source:'선수와 감독',lemma:'감독',pos:'NNG',hanja:'監督',senses};
const target={type:'hanja',text:'감독',gloss:'監督',dictionaryEvidence:evidence};
const run=(part,context='',models={vectors,aliases})=>selectLineGlosses([[part]],[{text:context}],{topics:{},semantics:models})[0][0];

test('signed, normalized Korean vectors bridge nonidentical words and reject target-only cues',()=>{
 assert.ok(vectors.get('선수')[1]<0);
 const v=vectorDecision(vectors,senses,'감독','선수와 감독');
 assert.equal(v.term,'선수');
 assert.equal(v.neighbor,'경기');
 assert.ok(v.score>.9&&v.margin>.9);
 assert.equal(vectorDecision(vectors,senses,'감독','감독'),null);
 assert.equal(vectorDecision(vectors,senses,'감독','선수 감독 감독'),null);
 assert.equal(vectorDecision(vectors,senses,'감독','선수 가 나 다 라 감독'),null);
 assert.equal(vectorDecision(vectors,[...senses,{...senses[1]}],'감독','선수와 감독'),null);
});
test('independent synonym witnesses respect POS, punctuation, target identity and conflicting senses',()=>{
 const choose=(text,lemma='감독')=>synonymDecision(aliases,senses,lemma,text);
 assert.equal(choose('那位教頭').label,'教練');
 assert.equal(choose('教 頭').sense.id,'sports');
 for(const text of ['教，頭','教\n頭','老師','安排','教'])assert.equal(choose(text),null);
 assert.equal(choose('教頭','다른말'),null);
 assert.equal(synonymDecision(aliases,[...senses,{...senses[1]}],'감독','教頭'),null);
});
test('weak guesses can be refined, edits and stronger evidence survive recomputation',()=>{
 const result=run(target);
 assert.equal(result.semantic.reason,'vector');
 assert.equal(displayAnnotation(result),'教練');
 assert.equal(result.gloss,'監督');
 assert.equal(run(result,'教頭').semantic.reason,'synonym');
 assert.equal(run(result,'導演').semantic,undefined);
 assert.equal(run(result,'',{}).semantic,undefined);
 assert.equal(run({...result,source:'custom',gloss:'我的標記'},'教頭').semantic,undefined);
 for(const extra of [{fragment:true},{frame:{continued:true}},{preference:{strong:true}},{source:'감독'}]){
  assert.equal(run({...target,dictionaryEvidence:{...evidence,...extra}}).semantic,undefined);
 }
 const ambiguous=new Map(vectors);
 ambiguous.set('영화',vectors.get('선수'));
 assert.equal(run(target,'',{vectors:ambiguous}).semantic,undefined);
 assert.equal(run({...target,gloss:'導演'}).semantic,undefined);
});
test('version, shape and vector magnitude errors fail closed, assets can load separately',async()=>{
 for(const change of [{dim:32},{revision:'old'},{data:'bad'},{words:['甲','경기','영화']},{words:['영화','경기','영화']},{data:'A'.repeat(model.data.length)}]){
  assert.throws(()=>decodeVectors({...model,...change},revision));
 }
 assert.throws(()=>decodeAliases({...bank,revision:'old'},revision));
 assert.throws(()=>decodeAliases({...bank,pairs:[['명사','導演','一',[]]]},revision));
 const urls=[];
 const result=await loadSemantics('/dict/',revision,async url=>{
  urls.push(url);
  return {ok:true,json:async()=>url.includes('aliases')?bank:{}};
 });
 assert.deepEqual(urls.sort(),['/dict/aliases-v1.json','/dict/vectors-v1.json']);
 assert.equal(result.vectors,null);
 assert.deepEqual(result.aliases,aliases);
 assert.deepEqual(await loadSemantics('/dict/',revision,async()=>{throw Error('offline');}),{vectors:null,aliases:null});
});

test('a Chinese paraphrase within one entry does not replace its verified Hanja spelling',()=>{
 const original={...target,gloss:'導演',dictionaryEvidence:{...evidence,hanja:'導演',
  senses:senses.map(s=>({...s,entryId:3}))}};
 assert.equal(displayAnnotation(run(original,'那位教頭')),'導演');
 const homograph={...original,dictionaryEvidence:{...original.dictionaryEvidence,
  senses:senses.map((s,i)=>({...s,entryId:i+1}))}};
 assert.equal(displayAnnotation(run(homograph,'那位教頭')),'教練');
});
