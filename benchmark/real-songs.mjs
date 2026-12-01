import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {searchTrackWithArtistAliases,getKoreanLyricsWithFallback,inspectLyricLanguage} from '../src/song-search.js';
import {chromium} from '@playwright/test';
import {loadBenchmarkAnalyzer} from './analyzer.mjs';
import {getDictionaryConverter} from '../src/krdict.js';
import {compareRealLyricLine,emptyShadow,mergeShadow} from './real-lyric-sense.mjs';
const catalog=JSON.parse(readFileSync(new URL('./song-catalog.json',import.meta.url),'utf8'));
import {selectSongs} from './song-split.mjs';
const split=process.env.SONG_SPLIT||'development';
const selected=selectSongs(catalog,{split,offset:Math.max(0,Number(process.env.SONG_OFFSET)||0),limit:Math.max(1,Math.min(catalog.length,Number(process.env.SONG_LIMIT)||20))});
const limit=selected.length;
const maxLines=Math.max(1,Math.min(12,Number(process.env.SONG_LINES)||4));
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const hash=s=>createHash('sha256').update(s).digest('hex');
const browser=await chromium.launch({headless:true});
const rows=[];
let shadowAnalyzer=null,shadowConvert=null;
try{shadowAnalyzer=await loadBenchmarkAnalyzer();shadowConvert=await getDictionaryConverter();}catch{console.warn('Real lyric shadow analyzer unavailable');}
const globalSeen=new Set();
try{
 for(const song of selected){
  const row={...song,status:'failed',sampled:0,preserved:0,translated:0,words:0,glossed:0,hanja:0,issues:[]};
  let page;
  try{
   const matches=await searchTrackWithArtistAliases(song.title,song.artist);
   const exact=matches.filter(t=>normalize(t.name)===normalize(song.title)&&!t.instrumental);
   if(!exact.length)throw Error('No exact title match');
   const track=exact[0],result=await getKoreanLyricsWithFallback(track,exact);
   row.trackId=result.track.id;
   if(!inspectLyricLanguage(result.lyrics).isKorean)throw Error('Not Korean lyrics');
   row.lyricsHash=hash(result.lyrics);
   // Sample distinct original lines by stable hash, never copy lyrics into
   // repository, CI logs, artifacts or public site.
   const candidates=[...new Set(result.lyrics.split(/\r?\n/).map(s=>s.trim()).filter(s=>/[가-힣]/u.test(s)&&s.length>=4&&s.length<=120))];
   row.availableLines=candidates.length;
   const sample=candidates.sort((a,b)=>hash(song.id+a).localeCompare(hash(song.id+b))).filter(s=>!globalSeen.has(normalize(s))).slice(0,maxLines);
   sample.forEach(s=>globalSeen.add(normalize(s)));
   if(!sample.length)throw Error('No unique Korean lines');
   row.sampled=sample.length;
   row.sampleHashes=sample.map(s=>hash(s.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu,''))); 
   row.rawSampleHashes=sample.map(hash);
   page=await browser.newPage();
   page.setDefaultTimeout(120000);
   await page.goto('http://127.0.0.1:4173/');
   await page.locator('#annotate').waitFor();
   await page.waitForFunction(()=>!document.querySelector('#annotate').disabled);
   await page.locator('#source').fill(sample.join('\n'));
   await page.locator('#annotate').click();
   await page.locator('#loading').waitFor({state:'hidden'});
   const shown=await page.locator('#output .lyric-entry').count();
   if(!shown)throw Error('No rendered annotations');
   if(!(await page.locator('#output .line-translation').count()))await page.locator('#toggleChinese').click();
   const actual=await page.locator('#output .lyric-entry').evaluateAll(entries=>entries.map(e=>{
    const line=e.querySelector('.lyric-line'),clone=line?.cloneNode(true);
    clone?.querySelectorAll('.gloss').forEach(n=>n.remove());
    const words=[...(line?.querySelectorAll('.word')||[])].map(w=>({text:w.firstChild?.textContent||'',gloss:w.querySelector('.gloss')?.textContent||'',hanja:w.classList.contains('hanja'),kind:w.dataset.kind||'',source:w.dataset.lexicalSource||'',provider:w.dataset.translationSource||'',unverified:w.dataset.hasUnverifiedGloss==='true'}));
    return {text:clone?.textContent||'',translation:e.querySelector('.line-translation')?.textContent||'',provider:e.querySelector('.line-translation')?.dataset.source||'',words};
   }));
   row.senseShadow=emptyShadow();row.providers={};row.missingByReason={};row.glossByProvider={};row.lineMetrics=[];
   for(let i=0;i<sample.length;i++){
    const a=actual[i];if(!a)continue;
    if(shadowAnalyzer&&shadowConvert){
     try{mergeShadow(row.senseShadow,await compareRealLyricLine(sample[i],a.translation,{analyzer:shadowAnalyzer,convert:shadowConvert}));}catch{row.senseShadow.unavailable++;}
    }
    const units=a.words.filter(w=>/[가-힣]/u.test(w.text));
    row.lineMetrics.push({hash:row.rawSampleHashes[i],preserved:a.text===sample[i],translated:!!a.translation,words:units.length,glossed:units.filter(w=>w.gloss).length});
    if(a.text===sample[i])row.preserved++;
    if(a.translation){row.translated++;row.providers[a.provider]=(row.providers[a.provider]||0)+1;}
    for(const w of a.words.filter(w=>/[가-힣]/u.test(w.text))){
     row.words++;if(w.gloss){row.glossed++;const key=w.provider||w.source||'unspecified';row.glossByProvider[key]=(row.glossByProvider[key]||0)+1;}else{const key=w.unverified?'unverified-machine-gloss':w.source==='grammar'?'unannotated-grammar':w.kind==='ambiguous'?'ambiguous-hanja':w.source||'unknown';row.missingByReason[key]=(row.missingByReason[key]||0)+1;}
     if(w.hanja)row.hanja++;
     if(/^\(\s*[?？]/u.test(w.gloss)||/無對應詞彙|無法翻譯/u.test(w.gloss))row.issues.push({line:i+1,kind:'diagnostic-gloss'});
    }
   }
   row.status=row.preserved===row.sampled?'ok':'text-mismatch';
  }catch(e){row.issues.push({kind:'execution',message:String(e.message||e).split('\n')[0].slice(0,200)});}
  finally{await page?.close();}
  rows.push(row);
  console.log(JSON.stringify({id:row.id,artist:row.artist,title:row.title,status:row.status,sampled:row.sampled,translated:row.translated,preserved:row.preserved,words:row.words,glossed:row.glossed,issues:row.issues.length}));
 }
}finally{await browser.close();}
const sum=k=>rows.reduce((n,r)=>n+(r[k]||0),0);
const mergeCounts=key=>rows.reduce((acc,r)=>{for(const [k,v] of Object.entries(r[key]||{}))acc[k]=(acc[k]||0)+v;return acc;},{});
const summary={senseShadow:{...rows.reduce((a,r)=>mergeShadow(a,r.senseShadow||{}),emptyShadow()),analyzer:shadowAnalyzer?.name||null,metric:'reference-free real lyric ranker disagreement; no human semantic labels'},missingByReason:mergeCounts('missingByReason'),glossByProvider:mergeCounts('glossByProvider'),split,requested:limit,successful:rows.filter(r=>r.status==='ok').length,acquired:rows.filter(r=>r.trackId).length,sampled:sum('sampled'),preserved:sum('preserved'),translated:sum('translated'),words:sum('words'),glossed:sum('glossed'),hanja:sum('hanja'),metric:'real lyric browser structural and coverage diagnostic; no human semantic or etymology gold labels; no lyric text persisted'};
mkdirSync('benchmark/results',{recursive:true});
writeFileSync(process.env.SONG_SPLIT==='validation'?'benchmark/results/real-songs-validation.json':'benchmark/results/real-songs.json',JSON.stringify({summary,rows},null,2));
console.log(JSON.stringify(summary));
if(summary.successful===0)process.exitCode=1;
