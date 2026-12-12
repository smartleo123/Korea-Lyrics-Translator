import test from 'node:test';
import assert from 'node:assert/strict';
import {vote,classify,summarize} from '../benchmark/independent-metrics.mjs';
const senses=[
 {id:'one',en:'star; planet',fr:'étoile',ja:'せいざ【星座】',es:'estrella',labels:['星星','明星']},
 {id:'two',en:'actor',fr:'acteur',ja:'はいゆう【俳優】',es:'actor',labels:['演員','明星']}
];
test('answer generation ignores Chinese and requires distinct languages',()=>{
 assert.equal(vote(senses,{zh:'星星',en:'A star and a planet'}),null);
 assert.equal(vote(senses,{en:'A star',es:'una estrella',zh:'演員'}),'one');
 assert.equal(vote(senses,{en:'An actor',ja:'新人俳優'}),'two');
});
test('one conflicting language vetoes a two-language majority',()=>{
 assert.equal(vote(senses,{en:'star',fr:'étoile',es:'actor'}),null);
});
test('ambiguous and substring-only matches cannot cast a vote',()=>{
 assert.equal(vote(senses,{en:'star actor',es:'actor'}),null);
 assert.equal(vote(senses,{en:'starter',fr:'étoile'}),null);
 assert.equal(vote(senses,{en:'star actor',fr:'étoile',es:'estrella'}),'one');
});
test('unmapped answers and blank results stay in the strict denominator',()=>{
 const rows=['星星','演員','','明星','星'].map((g,i)=>({lemma:i?'b':'a',sentence:i,ko:classify(senses,'one',g)}));
 const {counts:{ko}}=summarize(rows,['ko']);
 assert.equal(ko.strict,.2);
 assert.equal(ko.mappedOnly,.5);
 assert.equal(ko.unresolved,2);
 assert.equal(ko.missing,1);
 assert.equal(ko.macro,.5);
 assert.equal(summarize([],['ko']).counts.ko.strict,null);
});
import {paired} from '../benchmark/paired-panel.mjs';
test('paired comparisons check identity and resample whole lemmas',()=>{
 const a={rows:[0,1].map(start=>({lemma:'one',start,ko:'other'}))};
 const b={rows:a.rows.map(r=>({...r,ko:'hit'}))};
 assert.deepEqual(paired(a,b,'ko').bootstrap95,[1,1]);
 assert.throws(()=>paired(a,{rows:b.rows.toReversed()},'ko'));
 assert.throws(()=>paired(a,b,'missingMode'));
});
