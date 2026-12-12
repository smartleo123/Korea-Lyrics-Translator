// Synthetic four-line contexts for the same isolated noun. Two natural
// dictionary usages supply the context, with the noun itself redacted.
// A neutral bridge prevents the previous-line grammar rule from deciding it.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs';
import {splitLemma} from './rank-training.mjs';
import {contextSenses} from '../src/context-ranker.js';
import {DICTIONARY_REVISION,getDictionaryConverter} from '../src/krdict.js';
import {applyStanzaSenses} from '../src/stanza-sense.js';
import {phraseEvidence} from '../src/sense-selection.js';
import {displayAnnotation} from '../src/contextual-meaning.js';

const split=process.argv.includes('--dev')?'validation':'test';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const base='public/krdict/'+DICTIONARY_REVISION+'/';
const topics=read(base+'topics-v1.json').lexicon,convert=await getDictionaryConverter();
const known=new Set(['cases','holdout','unseen'].flatMap(n=>read('benchmark/sense-'+n+'.json').map(c=>c.lemma)));
for(const line of readFileSync('benchmark/lyric-contrasts.tsv','utf8').split('\n'))known.add(line.split('\t')[0]);
const norm=text=>text.normalize('NFKC').replace(/[^가-힣]/gu,'');
const cases=[],digest=createHash('sha256');
for(const file of readdirSync(base+'shards/tr/zh').sort()){
 const core=read(base+'shards/core/'+file);
 for(const [lemma,groups] of Object.entries(read(base+'shards/tr/zh/'+file))){
  if(!/^[가-힣]+$/u.test(lemma)||known.has(lemma)||splitLemma(lemma)!==split)continue;
  const senses=contextSenses(core[lemma],groups,convert).filter(s=>s.pos==='명사');
  const pair=senses.filter(s=>s.examples.length>=2&&s.labels.some(l=>!senses.some(o=>o!==s&&o.labels.includes(l)))).slice(0,2);
  if(pair.length<2)continue;
  const hidden=new Set(pair.flatMap(s=>s.examples.slice(-2).map(norm)));
  if(hidden.size!==4)continue;
  const bank=senses.map(s=>({...s,examples:s.examples.filter(x=>!hidden.has(norm(x)))}));
  const gloss=pair[0].labels.find(l=>!senses.some(s=>s!==pair[0]&&s.labels.includes(l)));
  for(const s of pair){
   const [left,right]=s.examples.slice(-2).map(t=>t.replaceAll(lemma,'…'));
   digest.update(JSON.stringify([lemma,left,right,s.id]));
   cases.push({part:{text:lemma,gloss,type:'native',dictionaryEvidence:{senses:bank,lemma,pos:'NNG'}},left,right,id:s.id});
  }
 }
}
const report={split,pairs:cases.length/2,sha256:digest.digest('hex')};
const plain=text=>[{text}];
for(const mode of ['isolated','stanza','blank','heading']){
 const boundary=mode==='blank'?[]:plain('[후렴]');
 const blocked=mode==='blank'||mode==='heading';
 const lines=cases.flatMap(c=>[plain(c.left),blocked?boundary:plain('그때'),[c.part],
  ...(blocked?[boundary,plain(c.right)]:[plain(c.right),[]]),[]]);
 const out=applyStanzaSenses(lines,[],topics,mode!=='isolated',phraseEvidence);
 const scores=cases.map(({part,id},i)=>{
  const result=out[i*6+2][0],gloss=displayAnnotation(result);
  if(mode==='heading'||mode==='blank')assert.equal(gloss,part.gloss);
  const matches=part.dictionaryEvidence.senses.filter(s=>s.labels.includes(gloss));
  return matches.length===1&&matches[0].id===id;
 });
 report[mode]={hits:scores.filter(Boolean).length,
  gains:scores.filter((hit,i)=>i%2&&hit).length,
  losses:scores.filter((hit,i)=>!(i%2)&&!hit).length,
  both:scores.filter((hit,i)=>!(i%2)&&hit&&scores[i+1]).length};
}
console.log(report);
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/stanzas-'+split+'.json',JSON.stringify(report,null,2));
assert.ok(report.pairs>200);
assert.equal(report.isolated.hits,report.pairs);
assert.ok(report.stanza.gains>0&&report.stanza.gains>=5*report.stanza.losses);
if(split==='test'){
 assert.equal(report.sha256,'6c54ba223cda134d1077d5bc97a05f5d4ca0b8e8855520e9b1091ae6fc63b5e5');
 assert.ok(report.stanza.hits>=941&&report.stanza.losses<=8);
}
