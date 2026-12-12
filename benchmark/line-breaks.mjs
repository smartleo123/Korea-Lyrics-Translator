// Split natural Korean examples after a marked argument. Test the actual
// displayed predicate with and without the boundary cue, no translation.
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {evaluateBreaks} from './break-metrics.mjs';
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {releasedShard} from './release-dictionary.mjs';
import {splitLemma} from './rank-training.mjs';
import {DICTIONARY_REVISION,getDictionaryConverter} from '../src/krdict.js';
import {contextSenses} from '../src/context-ranker.js';

const read=p=>JSON.parse(readFileSync(p,'utf8'));
const dir='public/krdict/'+DICTIONARY_REVISION+'/shards/';
const normalize=text=>text.normalize('NFKC').replace(/[^가-힣]/gu,'');
const excluded=new Set(['cases','holdout','unseen'].flatMap(n=>read('benchmark/sense-'+n+'.json').map(c=>c.lemma)));
for(const line of readFileSync('benchmark/lyric-contrasts.tsv','utf8').split('\n'))excluded.add(line.split('\t')[0]);
const convert=await getDictionaryConverter(),analyzer=await loadBenchmarkAnalyzer();
assert.equal(analyzer.name,'Kiwi');
const prepare=source=>({source,tokens:analyzer.analyze(source)});
const cases=[],hidden=new Set(),digest=createHash('sha256');
for(const file of readdirSync(dir+'tr/zh').sort()){
 const core=read(dir+'core/'+file);
 for(const [lemma,groups] of Object.entries(read(dir+'tr/zh/'+file))){
  if(!/^[가-힣]+다$/u.test(lemma)||excluded.has(lemma)||splitLemma(lemma)!=='test')continue;
  const senses=contextSenses(core[lemma],groups,convert);
  if(senses.length<2)continue;
  const seen=new Set(senses.flatMap(s=>s.examples.slice(0,-1)).map(normalize));
  for(const sense of senses){
   if(!['동사','형용사'].includes(sense.pos))continue;
   for(const text of sense.examples.slice(-1)){
    const key=normalize(text);
    if(seen.has(key)||hidden.has(key))continue;
    const tokens=analyzer.analyze(text);
    const hits=tokens.filter(t=>t.text+'다'===lemma&&['VA','VV'].includes(t.pos));
    if(hits.length!==1)continue;
    const at=tokens.indexOf(hits[0]);
    if(!/^JK[OSB]$/.test(tokens[at-1]?.pos)||tokens[at-2]?.pos!=='NNG')continue;
    const start=hits[0].start;
    if([...text][start-1]!==' ')continue;
    const before=prepare([...text].slice(0,start).join('').trimEnd());
    const after=prepare([...text].slice(start).join(''));
    // Keep split-induced tokenization errors in the denominator.
    hidden.add(key);
    digest.update(JSON.stringify([lemma,text,sense.id,start]));
    cases.push({lemma,before,after,senses,id:sense.id});
   }
  }
 }
}
// Mask probes in every candidate, before the first dictionary cache read.
async function fetcher(url){
 const response=await releasedShard(url);
 if(!response.ok||!url.includes('/core/'))return response;
 const shard=await response.json();
 for(const entries of Object.values(shard))for(const e of entries)for(const s of e.s){
  if(s.ex)s.ex=s.ex.filter(ex=>!hidden.has(normalize(ex)));
 }
 return {ok:true,json:async()=>shard};
}
const result={revision:DICTIONARY_REVISION,hash:digest.digest('hex'),total:cases.length,lemmas:new Set(cases.map(c=>c.lemma)).size};
Object.assign(result,await evaluateBreaks(cases,fetcher));
console.log(result);
mkdirSync('benchmark/results',{recursive:true});
writeFileSync('benchmark/results/line-breaks.json',JSON.stringify(result,null,2));
assert.equal(result.hash,'5b6c3989c8abf6b3c7be45f6a532d5fbb3150e2d578f4a37953bd58af8e74e03');
assert.equal(result.total,468);
assert.ok(result.connected.hits>=200);
assert.ok(result.connected.gains>=5*result.connected.losses);
assert.ok(result.shuffled.losses<=10);
assert.ok(result.connected.hits>result.shuffled.hits);
