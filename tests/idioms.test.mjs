import test from 'node:test';
import assert from 'node:assert/strict';
import {selectLineGlosses} from '../src/sense-selection.js';
import {displayAnnotation} from '../src/contextual-meaning.js';
import {koreanPreference,preferKorean} from '../src/context-ranker.js';
import {rerankDictionaryLines} from '../src/dictionary-evidence.js';

const verb={text:'박았어',lemma:'박다',lexicalPos:'VV',gloss:'釘'};
const part=text=>({text});
const line=[part('가슴'),part('에'),part('  '),part('못을'),part(' '),verb];
const run=(parts,text='')=>selectLineGlosses([parts],[{text}])[0];
test('a long idiom attaches once to the inflected predicate and preserves offsets',()=>{
 const parts=run([...line,part(' 그리고 못을 '),verb]);
 assert.equal(parts.map(p=>p.text).join(''),'가슴에  못을 박았어 그리고 못을 박았어');
 assert.equal(parts.filter(p=>p.idiom?.show).length,1);
 assert.equal(displayAnnotation(parts[5]),'傷透心');
 assert.equal(displayAnnotation(parts.at(-1)),'釘');
 assert.equal(verb.idiom,undefined);
 assert.equal(parts[5].gloss,'釘');
 assert.equal(displayAnnotation(run(parts,'釘進木頭')[5]),'釘');
});
test('an idiom cannot cross a delimiter, line break, custom edit or embedded word',()=>{
 for(const prefix of ['가슴에, 못을 ','가슴에\n못을 ','가슴에 다른 못을 ','앞가슴에 못을 ','가슴에 못을']){
  assert.equal(run([part(prefix),verb]).at(-1).idiom?.show||false,false);
 }
 assert.equal(run([part('가슴에 '),{text:'못을',source:'custom'},part(' '),verb]).at(-1).idiom,undefined);
 assert.equal(run([...line.slice(0,-1),{...verb,lexicalPos:'NNG'}]).at(-1).idiom,undefined);
 const custom={...run(line).at(-1),source:'custom',gloss:'自訂'};
 assert.equal(displayAnnotation(custom),'自訂');
 assert.equal(run([custom]).at(-1).idiom,undefined);
});
test('a two-word idiom offers a hint and follows subtitle edits without losing the literal gloss',()=>{
 const original=run([part('가면을 '),{text:'쓰고',lemma:'쓰다',lexicalPos:'VV',gloss:'戴'}]);
 assert.equal(original[1].idiom.gloss,'偽裝');
 assert.equal(displayAnnotation(original[1]),'戴');
 const next=run(original,'他在偽裝');
 assert.equal(displayAnnotation(next[1]),'偽裝');
 assert.equal(displayAnnotation(run(next,'戴著面具')[1]),'戴');
});
const senses=[{pos:'명사',labels:['鳥'],examples:[]},{pos:'관형사',labels:['新的'],examples:[]}];
const e={lemma:'새',source:'새 소식',pos:'MM',senses,normalize:x=>x,context:'',
 options:senses.map(s=>({label:s.labels[0],description:''}))};
const token={text:'새',pos:'MM'};
test('a unique POS protects the modifier from a conflicting subtitle, including reranks',()=>{
 const preference=koreanPreference(e,[token]);
 const evidence={...e,preference};
 const p={gloss:'新的',dictionaryEvidence:evidence};
 assert.equal(rerankDictionaryLines([[p]],[{text:'一隻鳥'}])[0][0].gloss,'新的');
 assert.equal(koreanPreference(e,[token,token]),null);
 assert.equal(koreanPreference(e,[]),null);
 assert.equal(koreanPreference(e,[{...token,pos:'NNG'}]),null);
 const result={gloss:'另譯',provider:'other'};
 assert.equal(preferKorean(result,evidence,'另譯',''),result);
 assert.equal(preferKorean(result,{...e,preference:{...preference,strong:false}},'另譯',''),result);
});
