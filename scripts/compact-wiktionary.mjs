// Run after benchmark/extract-wiktionary.py. Retain only explicit Chinese
// labels usable by the POS-constrained literal matcher.
import {readFileSync,writeFileSync} from 'node:fs';
import {Converter} from 'opencc-js';
const convert=Converter({from:'cn',to:'tw'});
const {metadata,words}=JSON.parse(readFileSync('benchmark/results/wiktionary-index.json','utf8'));
const extra=JSON.parse(readFileSync('benchmark/results/wiktionary-expanded.json','utf8'));
const editions=extra.metadata.filter(e=>e.source.startsWith('zh-')&&e.sha256);
if(editions.length!==2)throw Error('Both Chinese editions are required');
for(const [lemma,rows] of Object.entries(extra.words)){
 for(const row of rows)if(row.source.startsWith('zh-'))(words[lemma]??=[]).push(row);
}
const entries={};
for(const lemma of Object.keys(words).sort()){
 const groups={};
 for(const {pos,label} of words[lemma]){
  const text=convert(label);
  if(!/^[㐀-鿿]{2,12}$/u.test(text))continue;
  const labels=groups[pos]??=[];
  if(!labels.includes(text))labels.push(text);
 }
 if(Object.keys(groups).length)entries[lemma]=groups;
}
const attribution={editions,source:metadata.source,sha256:metadata.sha256,authors:'Korean and Chinese Wiktionary contributors via Kaikki.org',
 license:'https://creativecommons.org/licenses/by-sa/4.0/',changes:'Korean headwords with selected Chinese labels converted to Traditional Chinese and grouped by POS'};
writeFileSync('src/wiktionary.json',JSON.stringify({attribution,entries})+'\n');
console.log(Object.keys(entries).length);
