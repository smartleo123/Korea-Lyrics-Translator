import test from 'node:test';
import assert from 'node:assert/strict';
import {rankStanza} from '../benchmark/stanza-rank.mjs';

const input={
 core:[{s:[{d:'사람의 신체',ex:[]}]},{s:[{d:'유리로 만든 그릇',ex:[]}]}],
 tr:[[['疾病','']],[['瓶子','']]],lemma:'병',baseline:'疾病',context:'那個',
 lines:['유리','병',''],at:1,convert:x=>x,
 analyze:line=>[{text:line,pos:'NNG'}]
};
test('neighbor evidence supports an attested sense and preserves literal current-line evidence',()=>{
 assert.equal(rankStanza(input),'瓶子');
 assert.equal(rankStanza({...input,context:'疾病纏身'}),'疾病');
});
test('stanza breaks, repeated targets, conflicting support and mismatched schemas retain baseline',()=>{
 for(const lines of [['유리','','병'],['유리','병','신체'],['유리','병','병']]){
  assert.equal(rankStanza({...input,lines,at:lines.indexOf('병')}),'疾病');
 }
 assert.equal(rankStanza({...input,tr:[]}),input.baseline);
});
