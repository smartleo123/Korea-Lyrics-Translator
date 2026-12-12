import test from 'node:test';
import assert from 'node:assert/strict';
import {selectLineGlosses} from '../src/sense-selection.js';
import {displayAnnotation} from '../src/contextual-meaning.js';
import {dictionaryDetail} from '../src/word-details.js';
import {loadTopics} from '../src/topic-loader.js';
import {neuralScore,exampleWeights,exampleDecision} from '../src/example-features.js';
import weights from '../src/context-weights.json' with {type:'json'};

const topics={인기:[5,'가수'],업적:[5],하늘:[5],천체:[5],가수:[4],유명:[2]};
const senses=[
 {id:'literal',pos:'명사',labels:['星星'],definition:'하늘 천체',examples:['하늘의 별']},
 {id:'other',pos:'명사',labels:['巨星'],definition:'(비유적으로) 인기 업적 유명',examples:['인기 있는 별']}
];
const star={text:'별',type:'native',gloss:'星星',dictionaryEvidence:{pos:'NNG',lemma:'별',senses}};
const text=t=>[{type:'plain',text:t}];
const run=(lines,translations=[],options={})=>selectLineGlosses(lines,translations,{topics,joinLines:true,...options});
test('preceding and following lines supply distinct, one-based clues and a matching example',async()=>{
 const query=[text('인기를 얻다'),text('오늘도'),[star],text('업적을 남기다')];
 const p=run(query)[2][0];
 assert.equal(displayAnnotation(p),'巨星');
 assert.equal(p.gloss,'星星');
 assert.equal(p.semantic.figurative,true);
 assert.deepEqual(p.semantic.cues,[{line:4,term:'업적'},{line:1,term:'인기'}]);
 assert.deepEqual(await dictionaryDetail(p),{id:'other',pos:'명사',example:'인기 있는 별'});
 assert.equal(star.semantic,undefined);
 assert.equal(run(query,[],{joinLines:false})[2][0].semantic,undefined);
 assert.equal(run(query,[],{topics:null})[2][0].semantic,undefined);
});
test('separate stanzas can assign different senses to identical words',()=>{
 for(const gap of [[],text('  '),text('[후렴]'),text('【후렴】'),text('# 후렴'),text('Chorus')]){
  const results=run([text('인기 업적'),[star],gap,[star],gap,text('업적 인기')]);
  assert.equal(displayAnnotation(results[1][0]),'巨星');
  assert.equal(displayAnnotation(results[3][0]),'星星');
 }
});
test('weak repeated evidence and related terms alone cannot decide a sense',()=>{
 assert.equal(run([text('가수'),[star]])[1][0].semantic,undefined);
 const repeat=Array.from({length:20},()=>text('유명 유명'));
 assert.equal(run([[star],...repeat])[0][0].semantic,undefined);
});
test('edits, strong Korean evidence and an explicit translation supersede stanza clues',()=>{
 const first=run([[star],text('인기 업적')]);
 assert.equal(displayAnnotation(first[0][0]),'巨星');
 const updated=run(first,[{text:'看著星星'}]);
 assert.equal(updated[0][0].semantic,undefined);
 assert.equal(displayAnnotation(updated[0][0]),'星星');
 const custom={...first[0][0],source:'custom',gloss:'我的星'};
 const line=run([[custom],text('인기 업적')])[0];
 assert.equal(displayAnnotation(line[0]),'我的星');
 assert.equal(line[0].semantic,undefined);
 for(const lock of [{frame:{continued:true}},{preference:{strong:true}}]){
  const protectedStar={...star,dictionaryEvidence:{...star.dictionaryEvidence,...lock}};
  assert.equal(run([[protectedStar],text('인기 업적')])[0][0].semantic,undefined);
 }
 assert.equal(displayAnnotation({...first[0][0],idiom:{show:true,gloss:'慣用語'}}),'慣用語');
});
test('the optional graph rejects mismatched and malformed data and survives outages',async()=>{
 const load=body=>loadTopics('./asset','rev',async()=>({ok:true,json:async()=>body}));
 assert.deepEqual(await load({revision:'rev',lexicon:topics}),topics);
 assert.equal(await load({revision:'old',lexicon:topics}),null);
 for(const row of [[],[6],[3,'<a>'],[3,12],null]){
  assert.equal(await load({revision:'rev',lexicon:{인기:row}}),null);
 }
 assert.equal(await loadTopics('./asset','rev',async()=>({ok:false})),null);
 assert.equal(await loadTopics('./asset','rev',async()=>{throw Error('offline');}),null);
});
test('fixed weights match the feature dimension and have finite permutation-independent scores',()=>{
 const sizes=[exampleWeights.length,16,8,1];
 for(let i=0;i<3;i++){
  assert.equal(weights[2*i].length,sizes[i+1]);
  assert.equal(weights[2*i+1].length,sizes[i+1]);
  assert.ok(weights[2*i].every(row=>row.length===sizes[i]));
 }
 assert.ok(weights.flat(2).every(Number.isFinite));
 assert.ok(Number.isFinite(neuralScore(exampleWeights)));
 const decision=order=>exampleDecision(order,'별','하늘의 천체 별');
 assert.equal(decision(senses).sense.id,'literal');
 assert.deepEqual(decision([...senses].reverse()),decision(senses));
});
