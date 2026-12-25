import {Garu} from "garu-ko/browser";
import {analyzeWithKiwi} from "./kiwi-client.js";
let kiwiTokens=new Map(),topics=null,semantics=null;
const garuTokens=new Map();
function tokensForLine(input){
 if(kiwiTokens.has(input))return kiwiTokens.get(input);
 if(!garuTokens.has(input)){
  const tokens=analyzer.analyze(input).tokens||[];
  if(garuTokens.size>=256)garuTokens.delete(garuTokens.keys().next().value);
  garuTokens.set(input,tokens);
 }
 return garuTokens.get(input);
}
import {annotateLine} from "./engine.js";
import {applyGaruLemmaGlosses} from "./lemma-lookup.js";
import {applyGrammarGlosses} from "./grammar-gloss.js";
import {bindE5Controls} from "./e5-controls.js";
import {loadSemantics} from "./semantic-model.js";
import {loadTopics} from "./topic-loader.js";
import {fillDictionaryGlosses,restoreDictionaryAnnotations,LOCAL_DICTIONARY,DICTIONARY_REVISION} from "./krdict.js";
import {recoverAttestedInflections} from "./inflection-recovery.js";
import {selectLineGlosses} from "./sense-selection.js";
import {rerankDictionaryLines} from "./dictionary-evidence.js";
import {COMMON_GLOSSARY} from "./glossary.js";
import {completeUnannotatedKorean,countKoreanCoverage} from "./coverage.js";
import {validateAnnotationLines} from "./annotation-validation.js";
import {annotateOrigins,decodeOrigins,displayKind,presentation,originDescription} from "./hanja-origin.js";
const displayAnnotation=part=>presentation(part).annotation;
let origins=null;

import {loadCache,saveCache} from "./cache.js";
import {splitLyrics} from "./layout.js";
import {saveAnnotatedPdf} from "./pdf-export.js";
import {searchTracks,searchTrackWithArtistAliases,artistMatches,artistNameVariants,searchArtistTracks,groupArtistTracks,getKoreanLyricsWithFallback} from "./song-search.js";
import {alignProvidedTranslations,translateLines,LINE_CACHE_KEY} from "./line-translation.js";
import {prepareBrowserTranslator} from "./browser-translation.js";
import {translateMissing,applyTranslations,translationCandidates,CACHE_KEY} from "./translation.js";
const $=id=>document.getElementById(id);
const hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
const helpDialog=$("helpDialog");
$("helpOpen").addEventListener("click",()=>helpDialog.showModal());
// Native dialog restores focus and supports Escape; clicking the dimmed
// backdrop also closes the modal without navigating away from the editor.
helpDialog.addEventListener("click",event=>{
 if(event.target===helpDialog)helpDialog.close();
});

import {dictionaryDetail} from "./word-details.js";
import {parseGlossary,bindGlossaryControls} from "./personal-glossary.js";
const KEY="korean-lyrics-custom-v1";
let custom={};
try{custom=parseGlossary(localStorage.getItem(KEY)||"{}");}catch{}
const PRIVACY_KEY="korean-lyrics-local-translation";
try{$("localTranslation").checked=localStorage.getItem(PRIVACY_KEY)==="true";}catch{}
// Only explicit user overrides can bypass dictionary and morphology evidence.
const overrides=()=>({...custom});
let analyzer=null,hanja=new Map(),initialized=false,lines=[],translationController=null,renderSerial=0,showChinese=false,lineTranslations=[],songSearchController=null,lyricImportController=null;
let lineCache=loadCache(localStorage,LINE_CACHE_KEY),translations=loadCache(localStorage,CACHE_KEY);
let browserTranslator=null;
let browserTranslatorPending=null;
function needsAutomaticKoreanTranslation(sourceLines=splitLyrics($("source").value),providedText=$("providedChinese").value){
 const supplied=alignProvidedTranslations(sourceLines,providedText);
 return sourceLines.some((line,i)=>/[가-힣]/u.test(line)&&!supplied[i]);
}
function getBrowserTranslator(userGesture=false){
 if(browserTranslator)return Promise.resolve(browserTranslator);
 // A user click must not inherit a pending background availability check:
 // the latter cannot trigger Chrome's gesture-gated language-pack download.
 if(browserTranslatorPending&&!userGesture)return browserTranslatorPending;
 const pending=prepareBrowserTranslator({
  allowDownload:userGesture,userGesture,
  onDownload:percent=>{
   if(!loading.hidden)loadingDetail.textContent="瀏覽器翻譯語言包："+percent+"%";
  }
 }).then(result=>{if(result)browserTranslator=result;return result;})
   .catch(()=>null).finally(()=>{if(browserTranslatorPending===pending)browserTranslatorPending=null;});
 browserTranslatorPending=pending;
 return pending;
}
const output=$("output"),notice=$("notice"),status=$("stats"),loading=$("loading"),loadingDetail=$("loadingDetail");
const readerDialog=$("readerDialog"),readerLyrics=$("readerLyrics");
let readerFontSize=30;
function refreshReader(){
 if(!readerDialog.open)return;
 $("readerTitle").textContent=$("title").value.trim()||"歌詞閱讀模式";
 readerLyrics.replaceChildren(...Array.from(output.children,node=>{
  const clone=node.cloneNode(true);
  // Word and line editing belong to the normal annotation pane, not reading mode.
  clone.querySelectorAll(".word,.line-translation").forEach(item=>{
   item.removeAttribute("tabindex");
   item.removeAttribute("title");
  });
  return clone;
 }));
}
function setReaderFontSize(value){
 readerFontSize=Math.max(20,Math.min(54,value));
 readerLyrics.style.setProperty("--reader-font-size",readerFontSize+"px");
 $("readerFontSize").textContent=readerFontSize+"px";
 $("readerSmaller").disabled=readerFontSize<=20;
 $("readerLarger").disabled=readerFontSize>=54;
 try{localStorage.setItem("korean-lyrics-reader-font-size",String(readerFontSize));}catch{}
}
try{
 const savedSize=Number(localStorage.getItem("korean-lyrics-reader-font-size"));
 if(Number.isFinite(savedSize)&&savedSize>=20&&savedSize<=54)readerFontSize=savedSize;
}catch{}
setReaderFontSize(readerFontSize);
$("openReader").addEventListener("click",()=>{
 if(!lines.length||loading.hidden===false)return;
 readerDialog.showModal();
 refreshReader();
 $("closeReader").focus();
});
$("closeReader").addEventListener("click",()=>readerDialog.close());
$("readerSmaller").addEventListener("click",()=>setReaderFontSize(readerFontSize-4));
$("readerLarger").addEventListener("click",()=>setReaderFontSize(readerFontSize+4));
readerDialog.addEventListener("click",event=>{if(event.target===readerDialog)readerDialog.close();});
readerDialog.addEventListener("close",()=>readerLyrics.replaceChildren());

function message(s){notice.textContent=s;}
function syncOutputTitle(){
 $("outputTitle").textContent="02　"+($("title").value.trim()||"歌詞標註結果");
 if(readerDialog.open)$("readerTitle").textContent=$("title").value.trim()||"歌詞閱讀模式";
}
async function loadOrigins(){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),15000);
 try{
  const response=await fetch(LOCAL_DICTIONARY+"origins-v1.json",{signal:controller.signal});
  if(!response.ok)throw Error("詞源索引 HTTP "+response.status);
  return decodeOrigins(await response.json(),DICTIONARY_REVISION);
 }catch(error){
  console.warn("無法載入詞源索引，使用基本詞典",error);
  return null;
 }finally{clearTimeout(timer);}
}
async function initialize(){
  message("正在載入韓語形態分析模型及漢字詞典…");
  try{
    const [g,dictResponse,index]=await Promise.all([Garu.load({modelUrl:import.meta.env.BASE_URL+"model.gmdl"}),fetch(import.meta.env.BASE_URL+"hanja-dict.json"),loadOrigins()]);
    if(!dictResponse.ok)throw new Error("漢字詞典 HTTP "+dictResponse.status);
    const raw=await dictResponse.json();
    origins=index;hanja=new Map(Object.entries(raw));analyzer=g;initialized=true;
    message("已載入 Garu 形態分析與 "+hanja.size.toLocaleString()+" 筆基本漢字詞"+(origins?"，已啟用詞源核對。":"，詞源索引未載入。"));
    $("annotate").disabled=false;
    if($("source").value.trim())render();
  }catch(e){
    console.error(e);
    message("分析引擎載入失敗（"+e.message+"）。請檢查網路後重新整理；為避免誤判，已停止自動標註。");
    $("annotate").disabled=true;
  }
}
function enhanceLine(parts,tokens=[],source=parts.map(p=>p.text).join("")){
 parts=applyGrammarGlosses(parts,tokens,source);
 // Recover full eojeols from Garu rather than translating detached suffixes.
 // Do not apply song-specific word patches or Chinese-sentence-to-Hanja rules.
 parts=completeUnannotatedKorean(parts);
 for(const part of parts){
  if(["native","unknown","ambiguous"].includes(part.type)&&!part.gloss&&hasOwn(COMMON_GLOSSARY,part.text)){
   part.gloss=COMMON_GLOSSARY[part.text];
   part.translationSource="lexicon";
  }
 }
 return applyGaruLemmaGlosses(parts,tokens,COMMON_GLOSSARY);
}
function analyzeLine(input){
 if(!input)return [];
 try{
  const tokens=tokensForLine(input);
  return enhanceLine(annotateLine(input,tokens,hanja,overrides()),tokens,input);
 }catch(err){
  console.warn("Garu analysis failed",err);
  return enhanceLine(annotateLine(input,[],hanja,overrides()),[],input);
 }
}
function senseExplanation(w){
 const sense=w.semantic;
 if(!sense)return "";
 if(sense.reason==="e5")return (sense.figurative?"詞典比喻義 · ":"")+"E5 韓文整句與詞典釋義比對"+(sense.adapted?"（例句微調）":"")+" · 原標註「"+w.gloss+"」";
 if(sense.reason==="synonym")return "中文譯文「"+sense.alias+"」與詞典譯名近義";
 if(sense.reason==="vector")return "韓文詞向量推定 · 參考「"+sense.cues[0].term+"」與詞典「"+sense.neighbor+"」";
 if(sense.reason==="grade")return "同音詞暫依詞典學習級別推定，請核對語境";
 if(sense.reason==="consensus")return (sense.figurative?"詞典比喻義 · ":"")+"韓文例句與句型比對結果一致";
 if(sense.reason==="predicate")return (sense.figurative?"詞典比喻義 · ":"")+(sense.argument?"參考「"+sense.argument+"」的韓文搭配與詞典例句":"依韓文例句區分同一譯名的不同用法");
 if(sense.reason==="object")return (sense.figurative?"詞典比喻義 · ":"")+"參考受詞「"+sense.object+"」與詞典句型";
 const clues=sense.cues.map(c=>"第 "+c.line+" 行「"+c.term+"」").join("、");
 return (sense.figurative?"詞典比喻義":"段落語境推定")+(clues?" · 參考"+clues:"");
}
function wordTooltip(w){
 if(w.source==="custom")return "已儲存的自訂詞義，點擊可修改";
 if(w.semantic)return senseExplanation(w)+"，點擊可查看詞典說明或修正";
 if(w.idiom)return (w.idiom.continued?"跨行":"")+(w.idiom.show?"慣用語「":"可能的慣用語「")+w.idiom.phrase+"」"+w.idiom.gloss+"（韓國語基礎詞典），點擊可修正";
 if(w.dictionaryEvidence?.frame?.continued)return "韓文搭配參考上一行的「"+w.dictionaryEvidence.frame.surface+"」，點擊可修正";
 if(w.translationSource==="KRDICT-ko")return "依韓文詞性、搭配或韓國語基礎詞典例句推定，點擊可修正";
 if(w.dictionaryEvidence?.hanja&&w.gloss!==w.dictionaryEvidence.hanja)return "語境詞義，原漢字候選 "+w.dictionaryEvidence.hanja+"，點擊可修正";
 if(w.translationSource==="KRDICT-inflection")return "韓國語基礎詞典收錄的動詞活用與詞義，點擊可修正";
 if(w.translationSource==="KRDICT-context")return "依韓國語基礎詞典的搭配與中文譯文推定，點擊可修正";
 if(w.translationSource==="Wiktionary-context")return "依維基詞典的動詞與名詞搭配推定，點擊可修正";
 if(w.translationSource==="Wiktionary")return "維基詞典，詞性及中文譯文吻合，點擊可修正";
 if(w.translationSource==="KRDICT")return "韓國語基礎詞典（繁體中文詞義），點擊可修正";
 if(w.translationSource==="garu-compound")return "Garu 複合詞還原 + 內建詞義，點擊可修正";
 if(w.translationSource==="garu-lemma")return "Garu 還原詞幹 + 內建詞義，點擊可修正";
 if(w.translationSource==="grammar-evidence")return "韓語文法結構標註，點擊可修正";
 if(w.translationSource==="MyMemory")return w.contextEvidence==="not-literal"
  ?"單字機譯未在整句中文逐字出現；整句可能使用不同表達，點擊可修正"
  :"MyMemory 單字機譯，請依整句確認；點擊修改";
 if(w.translationSource==="lexicon"||w.translationSource?.startsWith("curated"))return "內建中文詞義，點擊可修正";
 if(w.choices?.length)return "候選："+w.choices.join("／")+"（點擊選擇）";
 return "點擊修改詞源與註解";
}
function lineTranslationTooltip(source){
 if(source==="provided")return "自行提供的中文譯文，點擊可修正";
 if(source==="edited")return "已手動修正的中文譯文，點擊可再修改";
 if(source==="Browser")return "瀏覽器內建翻譯（並非官方版本），點擊可修正";
 return "MyMemory 機器翻譯（並非官方版本），點擊可修正";
}
function translationSourceSummary(rows){
 const labels={Browser:"瀏覽器翻譯",MyMemory:"MyMemory",provided:"自行提供",edited:"手動修正"};
 const found=[...new Set((rows||[]).map(r=>r?.source).filter(Boolean))].map(s=>labels[s]||s);
 return found.length?"｜譯文 "+found.join("／"):"";
}

output.addEventListener("click",event=>{
 const wordEl=event.target.closest(".word[data-line][data-word]");
 if(wordEl&&output.contains(wordEl)){edit(Number(wordEl.dataset.line),Number(wordEl.dataset.word));return;}
 const lineEl=event.target.closest(".line-translation[data-line]");
 if(lineEl&&output.contains(lineEl))editLineTranslation(Number(lineEl.dataset.line));
});
output.addEventListener("keydown",event=>{
 if(event.key!=="Enter"&&event.key!==" ")return;
 const wordEl=event.target.closest(".word[data-line][data-word]");
 if(wordEl&&output.contains(wordEl)){event.preventDefault();edit(Number(wordEl.dataset.line),Number(wordEl.dataset.word));return;}
 const lineEl=event.target.closest(".line-translation[data-line]");
 if(lineEl&&output.contains(lineEl)){event.preventDefault();editLineTranslation(Number(lineEl.dataset.line));}
});
const e5=bindE5Controls(draw);
function draw(){
  applyOccurrenceEdits();
  if(occurrenceEdits.size)lines=selectLineGlosses(lines,lineTranslations,{joinLines:true,topics,semantics});
  lines=e5.update(lines,lineTranslations);
  for(const parts of lines){
   let tokens=[];
   try{tokens=tokensForLine(parts.map(p=>p.text).join(""));}catch{/* fallback below */}
   annotateOrigins(parts,tokens,tokens.length?origins:null,hanja);
  }
  const input=$("source").value.replace(/\r\n?/g,"\n");
  const fragment=document.createDocumentFragment();
  const stats={hanja:0,native:0,loan:0,unknown:0,ambiguous:0};
  let sourced=0;
  for(let i=0;i<lines.length;i++){
    const entry=document.createElement("div");entry.className="lyric-entry";
    const div=document.createElement("div");div.className="lyric-line";
    for(let j=0;j<lines[i].length;j++){
      const w=lines[i][j];
      if(w.type==="plain"){div.append(document.createTextNode(w.text));continue;}
      const element=document.createElement("span");
      const {kind,annotation,head,tail,suffix}=presentation(w);
      element.className="word "+(["ambiguous","unknown"].includes(kind)?"native":kind);
      element.tabIndex=0;
      element.dataset.line=String(i);
      element.dataset.word=String(j);
      element.dataset.kind=kind;
      element.dataset.lexicalSource=w.source||"";
      element.dataset.translationSource=w.semantic?(w.semantic.figurative?"KRDICT-figurative":"KRDICT-"+(w.semantic.reason||"stanza")):w.idiom?.show?"KRDICT-idiom":w.translationSource||"";
      element.dataset.hasUnverifiedGloss=String(Boolean(w.unverifiedGloss));
      element.title=[originDescription(w),wordTooltip(w)].filter(Boolean).join(" · ");
      if(w.origin?.spelling)element.dataset.hanja=w.origin.spelling;
      element.append(document.createTextNode(head));
      if(tail){
       const ending=document.createElement("span");
       ending.className="native";ending.textContent=tail;element.append(ending);
      }
      if(annotation){
        const note=document.createElement("span");note.className="gloss";
        // Only display meanings that pass the current evidence filters.
        note.textContent="("+annotation+")";
        if(suffix)note.classList.add("translation-note");
        element.append(note);
        if(suffix){
         const spelling=document.createElement("span");
         spelling.className="gloss origin";spelling.textContent=suffix;element.append(spelling);
        }
        if(w.semantic||w.idiom?.show||["KRDICT","KRDICT-ko","KRDICT-inflection","KRDICT-context","Wiktionary","Wiktionary-context"].includes(w.translationSource))sourced++;
      }
      div.append(element);
      if(!w.origin?.continuation)stats[kind]=(stats[kind]||0)+1;
    }
    entry.append(div);
    if(showChinese&&lineTranslations[i]?.text){
      const translation=document.createElement("div");
      translation.className="line-translation";
      translation.tabIndex=0;
      translation.dataset.line=String(i);
      translation.dataset.source=lineTranslations[i].source||"";
      translation.textContent=lineTranslations[i].text;
      translation.title=lineTranslationTooltip(lineTranslations[i].source);
      entry.append(translation);
    }
    fragment.append(entry);
  }
  output.replaceChildren(fragment);
  const coverage=countKoreanCoverage(lines,{displayGloss:displayAnnotation});
  status.textContent=(origins?"詞源核對已啟用｜":"基本模式｜")+"詞典 "+hanja.size.toLocaleString()+" 筆｜漢字詞 "+stats.hanja+
   "｜韓文詞義 "+coverage.glossed+"/"+coverage.words+
   "｜開源詞典補充 "+sourced+"｜未標註 "+coverage.missing+"｜外來語 "+stats.loan+
   translationSourceSummary(lineTranslations);
  syncOutputTitle();
  const hasOutput=lines.length>0&&Boolean(input.trim());
  $("download").disabled=!hasOutput;$("downloadPdf").disabled=!hasOutput;$("copy").disabled=!hasOutput;
  $("openReader").disabled=!hasOutput;
  refreshReader();
}
function setLoading(isLoading,detail="正在分析詞彙與取得中文註解…"){
 loading.hidden=!isLoading;
 output.hidden=isLoading;
 status.hidden=isLoading;
 if(isLoading){loadingDetail.textContent=detail;output.replaceChildren();status.textContent="";}
 const hasOutput=lines.length>0&&Boolean($("source").value.trim());
 $("annotate").disabled=isLoading||!initialized;
 $("toggleChinese").disabled=isLoading;
 $("sample").disabled=isLoading;
 $("download").disabled=isLoading||!hasOutput;
 $("downloadPdf").disabled=isLoading||!hasOutput;
 $("copy").disabled=isLoading||!hasOutput;
 $("openReader").disabled=isLoading||!hasOutput;
 if(isLoading&&readerDialog.open)readerDialog.close();
}
async function render({translatorPromise=null}={}){
 e5.reset();
 syncOutputTitle();
 if(!initialized){message("分析器尚未就緒。");return;}
 if(translationController)translationController.abort();
 const controller=new AbortController();
 translationController=controller;
 const serial=++renderSerial;
 const source=$("source").value.replace(/\r\n?/g,"\n");
 if(source!==editedSource){occurrenceEdits.clear();editedSource=source;}
 if(!source.trim()){
  lines=[];lineTranslations=[];setLoading(false);output.replaceChildren();status.textContent="";message("");return;
 }
 setLoading(true);
 message("");
 // Paint the loader before the potentially expensive morphological analysis.
 await new Promise(resolve=>requestAnimationFrame(resolve));
 if(controller.signal.aborted||serial!==renderSerial)return;
 let result,unsavedWordItems=0;
 try{
  const koreanLines=splitLyrics(source);
  const models=semantics?.vectors&&semantics?.aliases?semantics:loadSemantics(LOCAL_DICTIONARY,DICTIONARY_REVISION);
  const graph=topics||loadTopics(LOCAL_DICTIONARY+"topics-v1.json",DICTIONARY_REVISION);
  const providedText=$("providedChinese").value;
  // Prefer browser-local translation, with MyMemory as automatic fallback.
  if(needsAutomaticKoreanTranslation(koreanLines,providedText)){
   loadingDetail.textContent="正在確認瀏覽器韓中翻譯是否可用…";
   const resolved=await (translatorPromise||getBrowserTranslator(false));
   if(resolved)browserTranslator=resolved;
   if(controller.signal.aborted||serial!==renderSerial)return;
  }
  // Stage 1: scan stanzas and translate BEFORE morphological annotation.
  // Even with Chinese subtitles hidden, whole-song translations guide disambiguation.
  loadingDetail.textContent="逐行翻譯完整韓文句子…";
  const lineResult=await translateLines(koreanLines,{
    allowRemote:!$("localTranslation").checked,provided:providedText,cache:lineCache,signal:controller.signal,browserTranslator,
    onProgress:({attempted,total})=>{
      if(!controller.signal.aborted&&serial===renderSerial)
        loadingDetail.textContent="語境翻譯中 "+attempted+" / "+total+"…";
    }
  });
  if(lineResult.translated)saveCache(localStorage,LINE_CACHE_KEY,lineCache);
  if(controller.signal.aborted||serial!==renderSerial)return;
  lineTranslations=lineResult.rows;

  // Stage 2: Garu and the etymology dictionary classify Korean tokens.
  // A Chinese rendering never proves a Chinese-character origin.
  loadingDetail.textContent="進行形態分析與詞源標註…";
  kiwiTokens=new Map();
  // The released benchmark gate enables Kiwi only if the same pinned WASM
  // model beats or matches Garu on the independent targeted morphology set.
  try{
   const response=await fetch(import.meta.env.BASE_URL+"kiwi-quality.json",{signal:controller.signal});
   if(response.ok&&(await response.json()).enabled===true){
    loadingDetail.textContent="正在載入 Kiwi 韓語分析模型（首次需要下載）…";
    const unique=[...new Set(koreanLines.filter(line=>/[가-힣]/u.test(line)))];
    const rows=await analyzeWithKiwi(unique);
    if(controller.signal.aborted||serial!==renderSerial)return;
    kiwiTokens=new Map(unique.map((line,i)=>[line,rows[i]]).filter(([,tokens])=>tokens?.length));
   }
  }catch(error){console.warn("Kiwi unavailable; using Garu",error);}
  if(controller.signal.aborted||serial!==renderSerial)return;
  lines=koreanLines.map(analyzeLine);
  // Supplement Garu with dictionary-attested inflections, never a guessed suffix.
  loadingDetail.textContent="正在確認韓語活用詞形…";
  await recoverAttestedInflections(lines,lineTranslations,{signal:controller.signal});
  if(controller.signal.aborted||serial!==renderSerial)return;
  // Fill missing meanings from a real Korean learner dictionary before
  // calling an approximate translation service.
  loadingDetail.textContent="正在查詢開源韓中詞典…";
  let koreanContext=false;
  try{
   const quality=await fetch(import.meta.env.BASE_URL+"sense-quality.json",{signal:controller.signal});
   if(quality.ok)koreanContext=(await quality.json()).enabled===true;
  }catch{}
  if(controller.signal.aborted||serial!==renderSerial)return;
  const dictionaryResult=await fillDictionaryGlosses(lines,{joinLines:true,koreanContext,morphologies:koreanLines.map(line=>{try{return tokensForLine(line);}catch{return [];}}),signal:controller.signal,contexts:lineTranslations,onProgress:({completed,total})=>{
    if(!controller.signal.aborted&&serial===renderSerial)
      loadingDetail.textContent="開源詞典查詢中 "+completed+" / "+total+"…";
  }});
  if(controller.signal.aborted||serial!==renderSerial)return;
  applyTranslations(lines,translations,{contexts:koreanLines});
  // No deletion-based retranslation: it is not a reliable word alignment
  // algorithm, and may invent glosses unrelated to the Korean morphology.
  // Missing terms continue to the optional dictionary/MT fallback.
  // Only words that remain without a contextual/dictionary gloss use
  // independent vocabulary MT. Never share this fallback across songs.
  const {total}=translationCandidates(lines,translations,80,{contexts:koreanLines});
  if(total&&!$("localTranslation").checked&&!lineResult.quotaExceeded){
    loadingDetail.textContent="正在補充尚未收錄的韓文詞義…";
    result=await translateMissing(lines,{
      cache:translations,contexts:koreanLines,signal:controller.signal,
      onItem:()=>{
        unsavedWordItems++;
        if(unsavedWordItems>=5){saveCache(localStorage,CACHE_KEY,translations);unsavedWordItems=0;}
      },
      onProgress:({attempted,total:requestTotal})=>{
        if(!controller.signal.aborted&&serial===renderSerial)
          loadingDetail.textContent="正在補充韓文詞義 "+attempted+" / "+requestTotal+"…";
      }
    });
  }
  if(controller.signal.aborted||serial!==renderSerial)return;
  applyTranslations(lines,translations,{contexts:koreanLines});
  const [resolvedGraph,resolvedModels]=await Promise.all([graph,models]);
  if(controller.signal.aborted||serial!==renderSerial)return;
  topics=resolvedGraph;
  semantics=resolvedModels;
  // Evidence can guide manual review, but sentence translation does not
  // align individual words; preserve complete lexical annotations.
  lines=selectLineGlosses(lines,lineTranslations,{joinLines:true,topics,semantics});
  lines=validateAnnotationLines(lines,lineTranslations,{custom});
  if(controller.signal.aborted||serial!==renderSerial)return;
  draw();setLoading(false);
  const missing=result?result.failed+Math.max(0,result.total-result.attempted):0;
  const remaining=countKoreanCoverage(lines,{displayGloss:displayAnnotation}).missing;
  const incomplete=dictionaryResult.failed||dictionaryResult.skippedShards||lineResult.failed||lineResult.skipped||remaining;
  message(missing||incomplete?"歌詞標註完成；部分詞典或免費翻譯請求未取得詞義，未確認的字詞保留原文。":"歌詞標註完成。");
 }catch(e){
  if(controller.signal.aborted||serial!==renderSerial)return;
  console.error(e);
  draw();setLoading(false);
  message("翻譯服務暫時無法完成，已保留原文及現有詞典註解。");
 }finally{
  if(unsavedWordItems>0)saveCache(localStorage,CACHE_KEY,translations);
 }
}
const lineEditorDialog=$("lineEditor");
let editingLineIndex=-1;
lineEditorDialog?.addEventListener("click",event=>{
 if(event.target===lineEditorDialog)lineEditorDialog.close();
});
function editLineTranslation(index){
 if(!lineEditorDialog||!lines[index])return;
 editingLineIndex=index;
 const sourceLine=lines[index].map(p=>p.text).join("").trim();
 $("lineEditSource").textContent=sourceLine?"原句："+sourceLine:"";
 $("lineEditText").value=lineTranslations[index]?.text||"";
 lineEditorDialog.showModal();
 $("lineEditText").focus();
}
$("lineEditForm")?.addEventListener("submit",event=>{
 if(event.submitter?.value!=="save"||editingLineIndex<0||!lines[editingLineIndex])return;
 e5.reset();
 const nextText=$("lineEditText").value.trim();
 lineTranslations[editingLineIndex]=nextText?{text:nextText,source:"edited"}:null;
 lines=rerankDictionaryLines(lines,lineTranslations);
 lines=selectLineGlosses(lines,lineTranslations,{joinLines:true,topics,semantics});
 lines=validateAnnotationLines(lines,lineTranslations,{custom});
 draw();
 message("已更新第 "+(editingLineIndex+1)+" 行中文譯文。");
});
let editPosition;
let editedSource="";
const occurrenceEdits=new Map();
function positionKey(i,j){
 const offset=lines[i].slice(0,j).reduce((sum,part)=>sum+part.text.length,0);
 return JSON.stringify([i,offset,lines[i][j].text]);
}
function applyOccurrenceEdits(){
 if(!occurrenceEdits.size)return;
 for(let i=0;i<lines.length;i++){
  let offset=0;
  lines[i]=lines[i].map(part=>{
   const correction=occurrenceEdits.get(JSON.stringify([i,offset,part.text]));
   offset+=part.text.length;
   return correction?{text:part.text,lemma:part.lemma,lexicalPos:part.lexicalPos,...correction}:part;
  });
 }
}
const editorDialog=$("editor");
editorDialog.addEventListener("click",event=>{
 if(event.target===editorDialog)editorDialog.close();
});
$("editWord").addEventListener("input",()=>$("editWord").setCustomValidity(""));
function edit(i,j){
  const w=lines[i]?.[j];
  if(!w)return;
  $("editWord").setCustomValidity("");
  editPosition=[i,j];
  $("editScope").value="once";
  $("editWord").readOnly=true;
  const definition=w.semantic?w.semantic.description:w.dictionaryEvidence?.options?.find(item=>item.label===w.gloss)?.description;
  $("wordDetails").textContent=[originDescription(w),w.lemma?"原形 "+w.lemma:w.lemmaCandidates?.length?"候選原形 "+w.lemmaCandidates.join("、"):"",w.lexicalPos&&"詞性 "+w.lexicalPos,
    w.dictionaryEvidence?.frame?.continued&&"上一行搭配「"+w.dictionaryEvidence.frame.surface+"」",w.idiom&&(w.idiom.continued?"跨行詞典慣用語「":"詞典慣用語「")+w.idiom.phrase+"」"+w.idiom.gloss,w.dictionaryEvidence?.hanja&&"漢字候選 "+w.dictionaryEvidence.hanja,senseExplanation(w)||w.translationSource&&"詞義來源 "+w.translationSource,definition].filter(Boolean).join(" · ");
  $("editWord").value=w.text;$("editGloss").value=displayAnnotation(w)||"";
  $("editType").value=displayKind(w)==="ambiguous"?"unknown":displayKind(w);
  if(w.choices?.length) {
    $("editGloss").placeholder="漢字候選："+w.choices.join("／");
  } else $("editGloss").placeholder="例如：容恕";
  editorDialog.showModal();
  const position=editPosition;
  dictionaryDetail(w).then(detail=>{
   if(!detail||editPosition!==position||!editorDialog.open)return;
   $("wordDetails").textContent+=" · KRDICT "+detail.id+(detail.pos?" · "+detail.pos:"")+(detail.example?" · 例句 "+detail.example:"");
  }).catch(()=>{});

}
$("editForm").addEventListener("submit",e=>{
  if(e.submitter?.value!=="save")return;
  const wordInput=$("editWord");
  const word=wordInput.value.trim(),type=$("editType").value,gloss=$("editGloss").value.trim();
  if(!/^(?:[가-힣]+|[A-Za-z][A-Za-z0-9'_’\-]*)$/.test(word)){
    e.preventDefault();
    wordInput.setCustomValidity("詞彙請輸入純韓文或英文單字。");
    wordInput.reportValidity();
    return;
  }
  wordInput.setCustomValidity("");
  const key=positionKey(...editPosition);
  if($("editScope").value==="once"){
   occurrenceEdits.set(key,{type,gloss,source:"custom"});
   draw();message("已修正這一處詞義："+word);return;
  }
  const updated={...custom,[word]:{type,gloss,source:"custom"}};
  try{localStorage.setItem(KEY,JSON.stringify(updated));}
  catch{e.preventDefault();message("瀏覽器無法儲存全域修正。");return;}
  custom=updated;occurrenceEdits.delete(key);
  // Local correction must not start dozens of MyMemory calls again,
  // while preserving already-fetched KRDICT / attested-inflection glosses.
  const previousLines=lines;
  const fullSource=$("source").value;
  const sourceLines=splitLyrics(fullSource);
  lines=sourceLines.map(analyzeLine);
  restoreDictionaryAnnotations(lines,previousLines,custom);
  applyTranslations(lines,translations,{contexts:sourceLines});
  lines=selectLineGlosses(lines,lineTranslations,{joinLines:true,topics,semantics});
  lines=validateAnnotationLines(lines,lineTranslations,{custom});
  draw();message("已儲存修正："+word);
});
function esc(x){return String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function exportMarkup(){
const title=$("title").value.trim()||"韓語歌詞詞源對照";
const body=lines.map((parts,index)=>'<div class="line">'+parts.map(p=>{
 if(p.type==="plain")return esc(p.text);
 const {kind,annotation,head,tail,suffix}=presentation(p);
 return '<span class="'+(["ambiguous","unknown"].includes(kind)?"native":kind)+'">'+esc(head)+(tail?'<span class="native">'+esc(tail)+'</span>':'')+
  (annotation?'<small'+(suffix?' class="translation-note"':'')+'>('+esc(annotation)+')</small>':"")+
  (suffix?'<small>'+esc(suffix)+'</small>':'')+'</span>';
}).join("")+'</div>'+(showChinese&&lineTranslations[index]?.text?'<div class="translation">'+esc(lineTranslations[index].text)+'</div>':"")).join("\n");
return '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>body{background:#10151e;color:white;font:19px/2 system-ui,"Noto Sans KR","Noto Sans TC",sans-serif;max-width:820px;margin:35px auto;padding:0 20px}.hanja{color:#ff667e}.native{color:white}.translation-note{color:#cfdbed}.loan{color:#c69bff}.unknown{color:#ffc77d}small{font-size:.74em;opacity:.8}.line{white-space:pre;min-height:1.6em;width:max-content;min-width:100%}small{white-space:nowrap}.translation{white-space:pre;color:#b7cced;font-size:.85em;border-left:2px solid #42658d;padding-left:12px;margin-bottom:10px}</style><h1>'+esc(title)+'</h1>'+body+'</html>';
}
function download(name,body,type){const url=URL.createObjectURL(new Blob([body],{type}));const a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}

function resetSongSearch(){
 songSearchController?.abort();lyricImportController?.abort();
 $("songResults").replaceChildren();$("songSearchStatus").textContent="";
}
async function importTrack(track,versions,button){
 lyricImportController?.abort();
 const controller=new AbortController();lyricImportController=controller;
 button.disabled=true;const status=$("songSearchStatus");
 status.textContent="正在取得韓文歌詞…";
 try{
  const found=await getKoreanLyricsWithFallback(track,versions,{signal:controller.signal});
  if(controller.signal.aborted)return;
  $("title").value=found.track?.name||track.name;
  $("artist").value=found.track?.artist||track.artist;
  $("source").value=found.lyrics;$("providedChinese").value="";
  syncOutputTitle();
  invalidateOutput();
  status.textContent=found.usedAlternative?"已找到其他版本的韓文歌詞，請確認內容。":"已帶入韓文歌詞，請確認內容後開始標註。";
  $("songResults").replaceChildren();$("source").focus();
 }catch(err){
  if(!controller.signal.aborted)status.textContent="讀取失敗："+err.message;
 }finally{button.disabled=false;}
}
function displayTracks(tracks,artistMode){
 const container=$("songResults");container.replaceChildren();
 const grouped=groupArtistTracks(tracks);
 const heading=document.createElement("p");heading.className="song-results-title";
 heading.textContent=artistMode?"相關歌曲（"+grouped.length+" 首）":"找到 "+grouped.length+" 首相關歌曲";
 container.append(heading);
 for(const group of grouped){
  const card=document.createElement("div");card.className="song-option";
  const meta=document.createElement("div"),title=document.createElement("strong"),artist=document.createElement("small");
  title.textContent=group.name;artist.textContent=group.artist;meta.append(title,artist);
  const controls=document.createElement("div");controls.className="song-option-actions";
  let select;
  if(group.versions.length>1){
   select=document.createElement("select");select.setAttribute("aria-label",group.name+" 的版本");
   group.versions.forEach((v,i)=>{
    const option=document.createElement("option");option.value=String(i);
    option.textContent=v.album||"版本 "+(i+1);select.append(option);
   });
   controls.append(select);
  }else if(group.versions[0].album){artist.textContent+=" · "+group.versions[0].album;}
  const button=document.createElement("button");button.type="button";button.textContent="帶入歌詞";
  const selected=()=>group.versions[Number(select?.value||0)];
  const update=()=>{button.disabled=!!selected().instrumental;};
  select?.addEventListener("change",update);update();
  button.onclick=()=>importTrack(selected(),group.versions,button);
  controls.append(button);card.append(meta,controls);container.append(card);
 }
 const hint=document.createElement("p");hint.className="song-results-info";
 hint.textContent="LRCLIB 單次最多約 20 筆搜尋結果；可改用歌名搜尋，或手動貼上歌詞。";
 container.append(hint);
}
async function runSongSearch(artistMode){
 const title=$("title").value.trim(),artist=$("artist").value.trim();
 const query=artistMode?artist:title,status=$("songSearchStatus");
 if(!query){status.textContent=artistMode?"請輸入歌手名稱。":"請輸入歌名。";return;}
 resetSongSearch();
 const controller=new AbortController();songSearchController=controller;
 status.textContent="正在搜尋歌曲…";
 $("findLyrics").disabled=true;$("findArtistSongs").disabled=true;
 try{
  let found=artistMode?await searchArtistTracks(artist,{signal:controller.signal}):await searchTrackWithArtistAliases(title,artist,{signal:controller.signal});
  if(controller.signal.aborted)return;
  if(!found.length&&!artistMode&&artist)found=await searchTracks(title,{signal:controller.signal});
  if(controller.signal.aborted)return;
  const matches=artistMode||!artist?found:found.filter(t=>artistMatches(t.artist,artist));
  if(!matches.length){
   const variants=artist?artistNameVariants(artist):[];
   status.textContent=artistMode
     ?"LRCLIB 尚未找到這個藝名對應的歌詞紀錄"+(variants.length>1?"（已嘗試英文／韓文藝名）":"")+"；不代表歌手不存在。可以改用歌曲名稱搜尋或自行貼上韓文歌詞。"
     :"LRCLIB 尚未收錄符合歌名"+(artist?"與歌手":"")+"的歌詞紀錄，並不代表歌曲不存在。可換個拼法或自行貼上歌詞。";
   return;
  }
  displayTracks(matches,artistMode);
  status.textContent="請選擇歌曲並帶入歌詞。";
 }catch(err){
  if(!controller.signal.aborted)status.textContent="搜尋失敗："+err.message+"。可重試或自行貼歌詞。";
 }finally{
  if(songSearchController===controller){$("findLyrics").disabled=false;$("findArtistSongs").disabled=false;}
 }
}
$("findLyrics").onclick=()=>runSongSearch(false);
$("findArtistSongs").onclick=()=>runSongSearch(true);
$("toggleChinese").onclick=()=>{
 showChinese=!showChinese;
 $("toggleChinese").setAttribute("aria-pressed",String(showChinese));
 $("toggleChinese").textContent=showChinese?"隱藏逐行中文翻譯":"顯示逐行中文翻譯";
 // Sentence translation is already acquired in the initial analysis.
 // Showing/hiding subtitles must not issue more network requests.
 if(lines.length&&!loading.hidden) return;
 if(lines.length)draw();
};

function invalidateOutput(){
 e5.reset();
 syncOutputTitle();
 if(translationController)translationController.abort();
 renderSerial++;
 lines=[];lineTranslations=[];
 output.replaceChildren();status.textContent="";
 setLoading(false);
 $("download").disabled=true;$("downloadPdf").disabled=true;$("copy").disabled=true;$("openReader").disabled=true;
 if(readerDialog.open)readerDialog.close();
 message($("source").value.trim()?"歌詞內容已修改，請按「自動標註歌詞」以更新結果。":"");
}
$("source").addEventListener("input",()=>{lyricImportController?.abort();occurrenceEdits.clear();invalidateOutput();});
$("localTranslation").addEventListener("change",()=>{
 try{localStorage.setItem(PRIVACY_KEY,String($("localTranslation").checked));}catch{}
 invalidateOutput();
});
bindGlossaryControls({
 entries:()=>custom,download,message,
 replace(next){
  localStorage.setItem(KEY,JSON.stringify(next));
  custom=next;invalidateOutput();
 },
 clearCache(){
  invalidateOutput();
  localStorage.removeItem(LINE_CACHE_KEY);localStorage.removeItem(CACHE_KEY);
  lineCache=loadCache(localStorage,LINE_CACHE_KEY);translations=loadCache(localStorage,CACHE_KEY);
 }
});
$("providedChinese").addEventListener("input",()=>{
 // Previously generated subtitles must not be shown/exported after edits.
 if(lines.length||!loading.hidden)invalidateOutput();
});
$("annotate").onclick=()=>{
 const translatorPromise=needsAutomaticKoreanTranslation()
  ?getBrowserTranslator(true):Promise.resolve(null);
 render({translatorPromise});
};

$("sample").onclick=()=>{$("artist").value="";$("providedChinese").value="";$("title").value="詞源對照範例";$("source").value="왜 너는 나를 만나서\n용서 못 해\n감각도 마비 충격 그 자체\n시선 고정 Li li like that\n사랑이 너무 아파";render();};
$("clear").onclick=()=>{resetSongSearch();$("source").value="";$("title").value="";$("artist").value="";$("providedChinese").value="";render();};
$("title").addEventListener("input",syncOutputTitle);
function safeFilename(title){
 return String(title).replace(/[\\/:*?"<>|\x00-\x1f]/g,"_").trim().slice(0,90)||"韓語歌詞";
}
$("download").onclick=()=>download(safeFilename($("title").value.trim()||"韓語歌詞")+"-詞源對照.html",exportMarkup(),"text/html;charset=utf-8");
$("downloadPdf").onclick=async()=>{
 const button=$("downloadPdf");
 if(button.disabled||!lines.length)return;
 button.disabled=true;
 const label=button.textContent;
 button.textContent="正在製作 PDF…";
 try{
  await saveAnnotatedPdf(lines,{title:$("title").value.trim()||"韓語歌詞詞源對照",showChinese,translations:lineTranslations});
  message("PDF 已產生並開始下載。");
 }catch(err){
  console.error("PDF export failed",err);
  message("PDF 下載失敗，請重試或改用 HTML 下載。");
 }finally{
  button.textContent=label;
  button.disabled=!lines.length||!$("source").value.trim()||!loading.hidden;
 }
};
$("copy").onclick=async()=>{try{await navigator.clipboard.writeText(lines.map((parts,i)=>{const annotated=parts.map(p=>{const {annotation,suffix}=presentation(p);return p.text+(annotation?"("+annotation+")":"")+suffix;}).join("");return showChinese&&lineTranslations[i]?.text?annotated+"\n"+lineTranslations[i].text:annotated;}).join("\n"));message("已複製標註文字。");}catch{message("複製失敗，請下載 HTML。");}};
$("annotate").disabled=true;
initialize();
