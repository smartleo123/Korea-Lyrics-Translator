import {readFileSync,writeFileSync,existsSync} from 'node:fs';
// Stress test only. A unique multi-character Chinese label in the
// reference is a weak target. Never send the reference to the model.
import {evaluateBreaks} from './break-metrics.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {DICTIONARY_REVISION,getDictionaryConverter,keyForLemma} from '../src/krdict.js';
import {contextSenses} from '../src/context-ranker.js';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const dir='public/krdict/'+DICTIONARY_REVISION+'/shards/';
const normalize=text=>text.normalize('NFKC').replace(/[^가-힣]/gu,'');
const excluded=new Set(['cases','holdout','unseen'].flatMap(n=>read('benchmark/sense-'+n+'.json').map(c=>c.lemma)));
for(const line of readFileSync('benchmark/lyric-contrasts.tsv','utf8').split('\n'))excluded.add(line.split('\t')[0]);
const convert=await getDictionaryConverter(),analyzer=await loadBenchmarkAnalyzer();
const prepare=source=>({source,tokens:analyzer.analyze(source)});
const cases=[],seen=new Set(),cache=new Map();
function get(type,lemma){
 const file=dir+type+'/'+keyForLemma(lemma)+'.json';
 if(!cache.has(file))cache.set(file,existsSync(file)?read(file):{});
 return cache.get(file)[lemma];
}
const ta=['tatoeba-pairs','tatoeba-fresh-pairs'].flatMap(f=>read('benchmark/results/'+f+'.json'));
const news=lang=>readFileSync((process.env.NTREX||'../ntrex')+'/NTREX-128/newstest2019-ref.'+lang+'.txt','utf8').trimEnd().split(/\r?\n/);
const zh=news('zho-TW'),nt=news('kor').map((source,i)=>({source,reference:zh[i]}));
for(const {source,reference} of [...ta,...nt]){
 const key=normalize(source),zhText=convert(reference);
 if(seen.has(key))continue;
 const tokens=analyzer.analyze(source);
 for(const [i,t] of tokens.entries()){
  if(!/^(VV|VA)$/.test(t.pos)||!/^JK[OSB]$/.test(tokens[i-1]?.pos)||tokens[i-2]?.pos!=='NNG'||[...source][t.start-1]!==' ')continue;
  const lemma=t.text+'다';
  if(excluded.has(lemma)||tokens.filter(o=>o.text===t.text).length!==1)continue;
  const senses=contextSenses(get('core',lemma),get('tr/zh',lemma),convert);
  if(senses.length<2||senses.some(s=>s.examples.some(e=>normalize(e)===key)))continue;
  const hits=senses.filter(s=>s.labels.some(l=>l.length>=2&&zhText.includes(l)));
  if(hits.length!==1)continue;
  seen.add(key);
  cases.push({lemma,id:hits[0].id,senses,before:prepare([...source].slice(0,t.start).join('').trimEnd()),after:prepare([...source].slice(t.start).join(''))});
  break;
 }
}

assert.equal(analyzer.name,'Kiwi');
assert.equal(nt.length,1997);
assert.ok(cases.length>0);
const result={total:cases.length,lemmas:new Set(cases.map(c=>c.lemma)).size,
 hash:createHash('sha256').update(JSON.stringify(cases.map(c=>[c.lemma,c.id,c.before.source,c.after.source]))).digest('hex'),
 ...await evaluateBreaks(cases)};
console.log(result);
writeFileSync('benchmark/results/external-line-breaks.json',JSON.stringify(result,null,2));
