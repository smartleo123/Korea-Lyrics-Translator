import test from 'node:test';
import assert from 'node:assert/strict';
import {annotateOrigins,decodeOrigins,displayKind,presentation,originDescription} from '../src/hanja-origin.js';

const db=decodeOrigins({
 version:1,revision:'r',collisions:{시간:4},context:{31:'산책',32:'멀어'},
 nouns:{시간:[[10,'時間',1]],기적:[[11,'奇跡',3]],노래:[[12,'',1]],운명:[[20,'運命',3],[21,'殞命',0]],
  거리:[[31,'',1],[32,'距離',1]],사랑:[[41,'',1],[42,'舍廊',0]],밤:[[51,'',1],[52,'',0]]},
 predicates:{사랑하다:'',소중하다:'所重',변하다:'變'},modifiers:{MAG영원히:'永遠'},
 extra:{동양미:'東洋美',영원:'永遠'}
},'r');
const old=new Map([['사랑',['舍廊']],['노래',['老來']],['동양',['東洋']],['거리',['距離']]]);
const part=(text,gloss='',type='native')=>({text,gloss,type});
function render(parts,rows){
 let offset=0;
 const tokens=rows.map(([text,pos,surface=text])=>{
  const start=offset;offset+=[...surface].length;
  return {text,pos,start,end:offset};
 });
 annotateOrigins(parts,tokens,db,old);
 return parts.map(p=>presentation(p));
}

test('word origins stay distinct from localized Chinese and preserve particles',()=>{
 const parts=[part('🌙 ','','plain'),part('기적이','奇蹟')];
 const [,p]=render(parts,[['🌙 ','SW'],['기적','NNG'],['이','JKS']]);
 assert.deepEqual(p,{head:'기적',tail:'이',annotation:'奇蹟',suffix:'〔奇跡〕',kind:'hanja'});
 assert.match(originDescription(parts[1]),/기적 → 奇跡/);
 assert.equal(parts[1].gloss,'奇蹟');
});

test('Sino-Korean components must cover a complete attested word',()=>{
 const parts=[part('동양','東洋','hanja'),part('미를','美國')];
 const rows=[['동양','NNG'],['미','XSN'],['를','JKO']];
 const output=render(parts,rows);
 assert.deepEqual(output.map(p=>p.annotation),['東洋','美']);
 assert.equal(output[1].tail,'를');
 assert.equal(parts[1].origin.continuation,true);
 parts[1].source='custom';parts[1].gloss='';
 const edited=render(parts,rows);
 assert.equal(edited[0].kind,'ambiguous');
 assert.equal(edited[1].annotation,'');
 assert.equal(parts[1].origin,undefined);
});

test('no guessing by character or across unseen suffixes and punctuation',()=>{
 const unknown=render([part('동양','東洋','hanja'),part('쯤')],[['동양','NNG'],['쯤','XSN']]);
 assert.equal(unknown[0].annotation,'');
 const rows=render([part('동양'),part('/','','plain'),part('미')],[['동양','NNG'],['/','SW'],['미','NNG']]);
 assert.equal(rows[2].kind,'native');
 assert.equal(rows[0].kind,'hanja');
});

test('native, mixed and grammatical uses veto a dictionary homophone',()=>{
 for(const [text,gloss,pos] of [['사랑','舍廊','NNG'],['노래','老來','NNG'],['밤','夜','NNG'],['시간','時間','VV'],['기적','奇跡','JKS']]){
  const [p]=render([part(text,gloss,'hanja')],[[text,pos]]);
  assert.equal(p.kind,'ambiguous');
  assert.equal(p.annotation,'');
 }
});

test('derived verbs and adverbs require a matching Korean record',()=>{
 for(const [text,rows,spell,tail] of [
  ['소중한',[['소중','XR'],['하','XSA','한']],'所重','한'],
  ['변했어',[['변하','VV','변했'],['어','EF']],'變','했어'],
  ['영원히',[['영원히','MAG']],'永遠','히']
 ]){
  const [p]=render([part(text)],rows);
  assert.equal(p.annotation,spell);
  assert.equal(p.tail,tail);
 }
 const [native]=render([part('사랑해','愛')],[['사랑','NNG'],['하','XSV','해']]);
 assert.equal(native.kind,'native');
 assert.equal(native.annotation,'愛');
});

test('one contextual entry can win but repeated homographs cannot share its cue',()=>{
 const t=()=>({...part('거리','距離','hanja'),dictionaryEvidence:{lemma:'거리',senses:[
  {pos:'명사',entryId:31,labels:['街道']},{pos:'명사',entryId:32,labels:['距離']}]}}),
  rows=[['거리','NNG'],[' ','SP'],['멀','VA'],['어','EF']];
 const p=t();
 assert.equal(render([p,part(' ','','plain'),part('멀어')],rows)[0].kind,'hanja');
 assert.equal(render([t(),part(' ','','plain'),part('산책')],[['거리','NNG'],[' ','SP'],['산책','NNG']])[0].annotation,'街道');
 const output=render([p,part(' ','','plain'),part('멀어'),part(' ','','plain'),t()],[...rows,[' ','SP'],['거리','NNG']]);
 assert.equal(output[0].kind,'ambiguous');
 assert.equal(output.at(-1).kind,'ambiguous');
});

test('entry ID tracks semantic reranking without stale origins',()=>{
 const p={...part('운명','命運'),dictionaryEvidence:{lemma:'운명',senses:[{entryId:20,id:'20-1'},{entryId:21,id:'21-1'}]}};
 for(const [id,gloss,spelling] of [['20-1','命運','運命'],['21-1','去世','殞命']]){
  p.semantic={id,gloss,reason:'e5'};
  const [view]=render([p],[['운명','NNG']]);
  assert.equal(view.annotation,gloss);
  assert.equal(view.suffix,'〔'+spelling+'〕');
 }
 annotateOrigins([p],[],null,old);
 assert.equal(p.origin,undefined);
 assert.equal(displayKind(p),'native');
 assert.throws(()=>decodeOrigins(db,'other'));
});

test('a supported translation can select a native entry but cannot invent a spelling',()=>{
 const p={...part('거리','街道','ambiguous'),dictionaryEvidence:{lemma:'거리',context:'走在街道上',senses:[
  {pos:'명사',entryId:31,labels:['大街','街道']},{pos:'명사',entryId:32,labels:['距離']}] }};
 const [native]=render([p],[['거리','NNG']]);
 assert.equal(native.annotation,'街道');
 assert.equal(native.kind,'ambiguous');
 p.gloss='遠方';p.dictionaryEvidence.context='遠方';
 assert.notEqual(render([p],[['거리','NNG']])[0].kind,'hanja');
});

test('deduplicate literal Hanja when a derived verb also has a gloss',()=>{
 const p={...part('소중','所重','hanja'),contextGloss:'珍貴',translationSource:'KRDICT'};
 const [result]=render([p,part('한')],[['소중','XR'],['하','XSA','한']]);
 assert.equal(result.annotation,'珍貴');
 assert.equal(result.suffix,'〔所重〕');
});

test('grade-only selection cannot overrule a competing origin',()=>{
 const p={...part('거리','距離','hanja'),dictionaryEvidence:{lemma:'거리',senses:[{id:'32-1',entryId:32,labels:['距離']}]},
  semantic:{id:'32-1',reason:'grade',gloss:'距離'}};
 assert.equal(render([p],[['거리','NNG']])[0].kind,'ambiguous');
});

test('an adjective and verb with the same surface use different verified origins',()=>{
 const database={...db,predicates:{유리하다:'',VA유리하다:'有利',VV유리하다:'遊離'}};
 for(const [pos,expected] of [['XSA','有利'],['XSV','遊離']]){
  const parts=[part('유리한')];
  annotateOrigins(parts,[{start:0,end:2,text:'유리',pos:'NNG'},{start:2,end:3,text:'하',pos}],database,old);
  assert.equal(parts[0].origin.spelling,expected);
  assert.equal(presentation(parts[0]).tail,'한');
 }
});

test('a rare homophone is a candidate in the details until supported by usage',()=>{
 const p=part('시간','時間','hanja');
 const [view]=render([p],[['시간','NNG']]);
 assert.equal(view.kind,'ambiguous');
 assert.equal(view.annotation,'');
 assert.match(originDescription(p),/待確認.*時間/);
 const tokens=[{start:0,end:2,text:'시간',pos:'NNG'}];
 annotateOrigins([p],tokens,{...db,common:{시간:1}},old);
 assert.equal(presentation(p).kind,'hanja');
 assert.equal(presentation(p).annotation,'時間');
});

test('a Korean cue cannot resurrect a homograph rejected by a supplied subtitle',()=>{
 const p={...part('거리','街道','ambiguous'),dictionaryEvidence:{lemma:'거리',context:'走在街道上',hanja:'距離',
  senses:[{entryId:31,pos:'명사',labels:['大街']},{entryId:32,pos:'명사',labels:['距離']}]}};
 const [view]=render([p,part(' ','','plain'),part('멀어')],[['거리','NNG'],[' ','SP'],['멀','VA'],['어','EF']]);
 assert.equal(view.kind,'ambiguous');
 assert.equal(view.annotation,'街道');
});

test('a grade prior cannot replace an established competing translation',()=>{
 const database={...db,nouns:{국가:[[1,'國家',2],[2,'國歌',0]]}};
 const p={...part('국가','國歌','ambiguous'),dictionaryEvidence:{lemma:'국가',senses:[
  {entryId:1,pos:'명사',labels:['國家']},{entryId:2,pos:'명사',labels:['國歌']}]}};
 annotateOrigins([p],[{text:'국가',pos:'NNG',start:0,end:2}],database,old);
 assert.equal(presentation(p).annotation,'國歌');
 assert.equal(presentation(p).kind,'ambiguous');
});
