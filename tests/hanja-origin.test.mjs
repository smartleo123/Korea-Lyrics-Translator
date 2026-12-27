import test from 'node:test';
import assert from 'node:assert/strict';
import {annotateOrigins,decodeOrigins,displayKind,presentation,originDescription} from '../src/hanja-origin.js';

const db=decodeOrigins({
 version:3,derived:{},verifiedLong:{},phrases:{},standard:{},contrast:{},revision:'r',collisions:{시간:4},context:{31:'산책',32:'멀어'},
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

test('a local collocation selects each occurrence by side and case particle',()=>{
 const database={...db,nouns:{사과:[[1,'謝過',3],[2,'沙果',1]]},
  phrases:{사과:{'<빨간':2,'를>받':1}}};
 const tokens=[
  ['빨간','VA',0],['사과','NNG',3],['와','JC',5],['사과','NNG',7],['를','JKO',9],['받','VV',11]
 ].map(([text,pos,start])=>({text,pos,start,end:start+text.length}));
 const parts=[part('빨간 ','','plain'),part('사과와'),part(' ','','plain'),part('사과를'),part(' ','','plain'),part('받아')];
 annotateOrigins(parts,tokens,database,old);
 assert.equal(parts[1].origin.spelling,'沙果');
 assert.equal(parts[3].origin.spelling,'謝過');
 assert.equal(presentation(parts[3]).tail,'를');
 tokens[4].text='가';
 annotateOrigins(parts,tokens,database,old);
 assert.ok(!parts[3].origin?.spelling);
 parts[1].dictionaryEvidence={lemma:'사과',context:'道歉',senses:[{pos:'명사',entryId:1,labels:['道歉']}]};
 parts[1].gloss='道歉';
 annotateOrigins(parts,tokens,database,old);
 assert.equal(parts[1].origin.spelling,'謝過');
});

test('recover an attested compound split at an internal particle but never consume a trailing particle',()=>{
 const database={...db,standard:{위로연:'慰勞宴',위로연을:'慰勞宴乙'}};
 const tokens=[['위','NNG'],['로','JKB'],['연','NNG'],['을','JKO']]
  .map(([text,pos],start)=>({text,pos,start,end:start+1}));
 const parts=[part('위로'),part('연을')];
 annotateOrigins(parts,tokens,database,old);
 assert.equal(parts[0].origin.spelling,'慰勞');
 assert.equal(parts[1].origin.spelling,'宴');
 assert.equal(presentation(parts[1]).tail,'을');
 parts[1].source='custom';
 annotateOrigins(parts,tokens,database,old);
 assert.ok(!parts[0].origin?.spelling);
 assert.equal(parts[1].origin,undefined);
});

test('unique standard forms respect names and explicit native entries',()=>{
 const database={...db,standard:{노래:'老來',서광:'曙光'}};
 for(const [text,pos,expected] of [['노래','NNG',''],['서광','NNP',''],['서광','NNG','曙光']]){
  const p=part(text);
  annotateOrigins([p],[{text,pos,start:0,end:2}],database,old);
  assert.equal(p.origin?.spelling||'',expected);
 }
 assert.throws(()=>decodeOrigins({...database,version:1},'r'));
 assert.throws(()=>decodeOrigins({...database,contrast:null},'r'));
});

test('definition evidence requires aligned pairs, one reading and a nearby cue',()=>{
 const database={...db,contrast:{선수:[['選手','경기운동',1],['船首','선박',1]]}};
 for(const [terms,start,expected] of [[['경기'],3,'選手'],[['선박'],3,'船首'],[['기운'],3,''],
    [['경기','선박'],3,''],[['경기'],30,''],[['선수','경기'],3,'']]){
  const p=part('선수');
  const tokens=[{text:'선수',start:0,end:2,pos:'NNG'},
   ...terms.map((text,i)=>({text,start:start+i*3,end:start+i*3+2,pos:'NNG'}))];
  annotateOrigins([p],tokens,database,old);
  assert.equal(p.origin?.spelling||'',expected);
 }
});

test('a name cluster needs evidence beyond a common spelling prior',()=>{
 const database={...db,common:{시간:1},contrast:{시간:[['時間','',1],['時艱','',1]]},context:{10:'시계'}};
 const p=part('시간');
 const tokens=['민수','유나','시간'].map((text,i)=>({text,pos:i===2?'NNG':'NNP',start:i*3,end:i*3+2}));
 const parts=[part('민수 유나 ','','plain'),p];
 annotateOrigins(parts,tokens,database,old);
 assert.equal(p.origin.candidate,'時間');
 assert.equal(p.origin.spelling,'');
 tokens.push({text:'시계',pos:'NNG',start:9,end:11});
 parts.push(part(' 시계','','plain'));
 annotateOrigins(parts,tokens,database,old);
 assert.equal(p.origin.spelling,'時間');
});

test('proper place needs agreement plus an adjacent locative particle',()=>{
 const database={...db,standard:{한라산:'漢拏山'},verifiedLong:{한라산:'place'}};
 const p=part('한라산에');
 const tokens=[{text:'한라산',pos:'NNP',start:0,end:3}];
 annotateOrigins([p],tokens,database,old);
 assert.ok(!p.origin?.spelling);
 tokens.push({text:'에',pos:'JKB',start:3,end:4});
 annotateOrigins([p],tokens,database,old);
 assert.equal(p.origin.spelling,'漢拏山');
 assert.equal(presentation(p).tail,'에');
 annotateOrigins([p],tokens,{...database,verifiedLong:{}},old);
 assert.ok(!p.origin?.spelling);
});

test('a typed adjective outranks the bare noun and hides its unrelated meaning',()=>{
 const database={...db,derived:{VA초범하다:'超凡'},standard:{초범:'初犯'},nouns:{초범:[[73,'初犯',0]]}};
 const p={...part('초범한','初犯'),dictionaryEvidence:{lemma:'초범'}};
 const tokens=[{text:'초범',pos:'NNG',start:0,end:2},{text:'하',pos:'XSA',start:2,end:3}];
 annotateOrigins([p],tokens,database,old);
 assert.equal(presentation(p).annotation,'超凡');
 assert.equal(presentation(p).suffix,'');
 assert.equal(presentation(p).tail,'한');
 assert.match(originDescription(p),/標準國語大辭典/);
 assert.equal(p.gloss,'初犯');
 const q=part('초범');
 annotateOrigins([q],tokens.slice(0,1),database,old);
 assert.equal(q.origin.spelling,'初犯');
});

test('registered inflections survive splitting, merged predicates and an unknown full form',()=>{
 const database={...db,derived:{VV추단되다:'推斷',VA자연스럽다:'自然',MAG확실히:'確實',VV회모하다:'懷慕'}};
 for(const [surface,rows,expected,tail] of [
  ['추단된다',[['추단','NNG',0,2],['되','XSV',2,3]],'推斷','된다'],
  ['자연스러운',[['자연스럽','VA',0,4]],'自然','스러운'],
  ['확실히',[['확실','XR',0,2],['히','XSM',2,3]],'確實','히'],
  ['회모하며',[['회모하며','NNG',0,4]],'懷慕','하며']
 ]){
  const p=part(surface);
  const tokens=rows.map(([text,pos,start,end])=>({text,pos,start,end}));
  annotateOrigins([p],tokens,database,old);
  assert.equal(presentation(p).annotation,expected);
  assert.equal(presentation(p).tail,tail);
  p.source='custom';
  annotateOrigins([p],tokens,database,old);
  assert.equal(p.origin,undefined);
 }
});

test('an undecided or native verb must not fall through to a similarly written noun',()=>{
 const database={...db,derived:{VV정류하다:[['停留','정차'],['整流','전류']],VV가축하다:''},
  standard:{정류:'整流',가축:'家畜'}};
 for(const [word,cue,expected] of [['정류','',''],['정류','전류','整流'],['가축','','']]){
  const p=part(word+'하다');
  const tokens=[{text:word,pos:'NNG',start:0,end:2},{text:'하',pos:'XSV',start:2,end:3}];
  if(cue)tokens.push({text:cue,pos:'NNG',start:5,end:7});
  annotateOrigins([p,part(' '+cue,'','plain')],tokens,database,old);
  assert.equal(p.origin?.spelling||'',expected);
 }
});

test('a compound spaced as two nouns requires a registered full spelling',()=>{
 const database={...db,nouns:{일기:[[7,'日氣',0],[8,'日記',0]]},extra:{일기예보:'日氣豫報'},
  contrast:{일기:[['日氣','',1],['日記','',1]]}};
 const p=part('일기');
 const tokens=[{text:'일기',pos:'NNG',start:0,end:2},{text:'예보',pos:'NNG',start:3,end:5}];
 for(const gap of [' ','.']){
  annotateOrigins([p,part(gap,'','plain'),part('예보')],tokens,database,old);
  assert.equal(p.origin?.spelling||'',gap===' '?'日氣':'');
 }
});

test('a shared two-character term needs a distinct Hanja link at each end',()=>{
 const database={...db,nouns:{열차:[[1,'列車',2]],기차:[[2,'汽車',1]],기적:[[3,'奇跡',3]]},
  contrast:{열차:[['列車','기차',1],['列次','',1]],기적:[['汽笛','기차',1],['奇跡','',1]]}};
 const p=part('기적');
 const tokens=[{text:'열차',pos:'NNG',start:0,end:2},{text:'기적',pos:'NNG',start:3,end:5}];
 for(const [link,expected] of [['汽車','汽笛'],['其次','奇跡']]){
  database.nouns.기차[0][1]=link;
  annotateOrigins([part('열차'),part(' ','','plain'),p],tokens,database,old);
  assert.equal(p.origin.spelling,expected);
 }
});

test('a split homograph uses an external clue, never its own fragments or a repeated target',()=>{
 const database={...db,contrast:{선수:[['選手','경기',1],['船首','선박',1]]}};
 const p=part('선수');
 const tokens=[{text:'선',pos:'NNG',start:0,end:1},{text:'수',pos:'NNG',start:1,end:2},
  {text:'경기',pos:'NNG',start:3,end:5}];
 annotateOrigins([p,part(' 경기','', 'plain')],tokens,database,old);
 assert.equal(p.origin.spelling,'選手');
 annotateOrigins([p,part(' 경기 선수','', 'plain')],[...tokens,{text:'선수',pos:'NNG',start:6,end:8}],database,old);
 assert.equal(p.origin,undefined);
});
