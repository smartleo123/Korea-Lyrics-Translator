import {attestedFrame} from './predicate-context.js';
import {refineGloss} from './gloss-refinement.js';
import {learnedExampleGloss,exampleDecision} from './example-features.js';
import {phraseEvidence,senseOptions} from './sense-selection.js';
import {validSense,posMap as categories} from './korean-sense.js';

const words=text=>String(text||'').match(/[가-힣]+/gu)||[];
const particles=/(?:으로|에서|에게|까지|부터|처럼|이|가|을|를|과|와|에|의|은|는|도|로|만)$/u;
function terms(text,root){
 const result=new Set();
 for(const word of words(text)){
  const stem=word.replace(particles,'');
  if(word===root||stem===root)continue;
  if(stem.length>=2)result.add(stem);
  else if(word.length>=2)result.add(word);
 }
 return result;
}

export function contextSenses(core,tr,convert){
 if(!Array.isArray(core)||!Array.isArray(tr)||core.length!==tr.length)return [];
 const senses=[];
 for(const [i,entry] of core.entries()){
  if(!Array.isArray(entry?.s)||!Array.isArray(tr[i])||entry.s.length!==tr[i].length)return [];
  for(const [j,sense] of entry.s.entries()){
   const row=tr[i][j];
   if(!Array.isArray(row)||typeof row[0]!=='string')continue;
   const labels=senseOptions(row[0]).map(convert).filter(l=>validSense(l)&&l.length<=32&&/[㐀-鿿]/u.test(l));
   if(labels.length)senses.push({id:entry.i+'-'+(j+1),labels,description:convert(row[1]||""),entryId:entry.i,pos:entry.p,
    level:entry.lv,pattern:typeof sense.ptn==='string'?sense.ptn:'',
    forms:Array.isArray(entry.fm)?entry.fm:[],definition:sense.d,examples:Array.isArray(sense.ex)?sense.ex:[]});
  }
 }
 return senses;
}

export function previousContextualGloss(senses,lemma,source,context,baseline){
 if(!baseline||senses.length<2||phraseEvidence(baseline,context)>=100)return baseline;
 const root=lemma.endsWith('다')?lemma.slice(0,-1):lemma;
 const query=terms(source,root);
 // A single shared character is useful only when multiple synonyms
 // corroborate it and no alternative sense contains that character.
 const supported=synonymSupport(senses,context);
 if(supported)return supported;
 const ranked=senses.map(sense=>{
  const samples=[sense.definition,...sense.examples];
  const evidence=samples.map(sample=>terms(sample,root));
  let score=0;
  for(const term of query){
   score+=evidence.filter(set=>set.has(term)).length;
  }
  return {sense,score};
 }).sort((a,b)=>b.score-a.score);
 const winner=ranked[0];
 if(winner.score-ranked[1].score<2||winner.sense.labels.includes(baseline))return baseline;
 if(context&&winner.sense.labels[0].length===1)return baseline;
 return winner.sense.labels[0];
}

function synonymSupport(senses,context){
 const matches=new Map();
 for(const sense of senses){
  for(const label of new Set(sense.labels)){
   for(const char of new Set(label)){
    if(!/[㐀-鿿]/u.test(char)||!context.includes(char))continue;
    if(!matches.has(sense))matches.set(sense,new Map());
    const support=matches.get(sense);
    if(!support.has(char))support.set(char,[]);
    support.get(char).push(label);
   }
  }
 }
 if(matches.size===1){
  const [support]=matches.values();
  for(const labels of support.values())if(labels.length>=2)return labels[0];
 }
 return '';
}

// A spelling can be attested for one noun but conflict with a homonym.
// Preserve the original spelling for edits and mark disputed origin ambiguous.
export function resolveHomograph(part,evidence,context){
 const {hanja,senses,normalize}=evidence;
 const normalized=normalize(context);
 const nouns=senses.filter(s=>s.pos==='명사'&&s.entryId);
 const original=nouns.filter(s=>s.labels.includes(hanja));
 const alternatives=nouns.filter(s=>!original.some(o=>o.entryId===s.entryId));
 const direct=nouns.flatMap(s=>s.labels.filter(l=>phraseEvidence(l,normalized)>=102));
 const supported=direct.length?new Set(direct).size===1?direct[0]:'':synonymSupport(nouns,normalized);
 const literal=direct.length>0&&supported;
 const otherEntry=alternatives.some(s=>s.labels.includes(supported))&&!original.some(s=>s.labels.includes(supported));
 const conflict=otherEntry&&(original.length>0||(literal&&new Set(nouns.map(s=>s.entryId)).size>1));
 // A gloss may also be a translation of the same Hanja, not a new spelling.
 const sameEntry=literal&&original.some(s=>s.labels.includes(supported));
 const preferred=evidence.preference;
 const protect=preferred?.strong&&original.includes(preferred.sense);
 const useMeaning=(sameEntry||(conflict&&!protect))&&!phraseEvidence(hanja,normalized);
 const refined=useMeaning&&refineGloss(supported,normalized,{lemma:evidence.lemma,pos:'NNG',senses:nouns});
 return {...part,type:useMeaning&&conflict?'ambiguous':'hanja',gloss:useMeaning?(refined||supported):hanja,
  choices:useMeaning&&conflict?[hanja]:undefined,translationSource:useMeaning?(refined?'KRDICT-context':'KRDICT'):undefined,
  dictionaryEvidence:{...evidence,context}};
}

export function contextualGloss(senses,lemma,source,context,baseline,fragment=false){
 const prior=previousContextualGloss(senses,lemma,source,context,baseline);
 if(!prior||phraseEvidence(prior,context)>0)return prior;
 return learnedExampleGloss(senses,lemma,source,prior,fragment);
}

// Only override contradictory translations with a clear morphological
// distinction or a large lead backed by multiple Korean usage examples.
export function koreanPreference({senses=[],lemma,source,pos,anchor,frame},tokens=[]){
 if(!source||senses.length<2||!['NNG','NNB','MM','VV','VA','MAG'].includes(pos))return null;
 const root=/^V/.test(pos)?lemma.slice(0,-1):lemma;
 if(tokens.filter(t=>t.text===root).length!==1||!tokens.some(t=>t.text===root&&t.pos===pos))return null;
 const compatible=senses.filter(s=>s.pos===categories[pos]);
 if(!compatible.length)return null;
 if(compatible.length===1&&['MM','NNB','VV','VA','MAG'].includes(pos)){
  return {sense:compatible[0],strong:true,reason:'pos'};
 }
 const pair=attestedFrame(compatible,frame,root);
 const top=exampleDecision(compatible,lemma,source,{linear:true});
 // An exact case-marked example is useful even on two-word fragments.
 // Alone it cannot override an existing Chinese translation.
 const fallback=pair?{sense:pair,strong:false,reason:'frame'}:null;
 if(!top)return fallback;
 const {sense,margin,definitionHit}=top;
 const containsAnchor=s=>s.examples.some(text=>words(text).some(w=>w.replace(particles,'')===anchor));
 // A noun preceding a predicate in the input cannot establish a pair
 // when the only example puts it after the predicate in a later clause.
 const attestedOrder=anchor&&anchor.length>=2&&sense.examples.some(text=>{
  const tokens=words(text);
  const at=tokens.findIndex(w=>w.replace(particles,'')===anchor);
  if(at<0)return false;
  const predicate=tokens.findLastIndex(w=>w.startsWith(root));
  return predicate<0||predicate>at;
 });
 if(anchor&&anchor.length>=2&&!attestedOrder&&containsAnchor(sense))return fallback;
 const collocation=attestedOrder&&compatible.filter(containsAnchor).length===1;
 const query=terms(source,root);
 const matched=sense.examples.some(text=>[...terms(text,root)].some(term=>query.has(term)&&!term.startsWith(root)));
 const strong=(margin>=1.6&&matched)||(collocation&&margin>=0.35);
 if(!strong&&!(margin>=0.65&&definitionHit))return fallback;
 return {sense,strong,margin,reason:collocation?'anchor':'example'};
}

export function preferKorean(result,evidence,context,prior){
 const pref=evidence.preference;
 if(!pref||(!pref.strong&&context))return result;
 if(phraseEvidence(result.gloss,context)>=102&&pref.reason!=='pos'&&pref.margin<1.6)return result;
 const labels=pref.sense.labels;
 if(labels.includes(prior)&&(!context||!phraseEvidence(result.gloss,context)))return result;
 if(labels.includes(result.gloss)&&(!prior||prior===result.gloss))return result;
 const conflicts=label=>evidence.senses.some(s=>s!==pref.sense&&s.labels.includes(label));
 // Never veto a paraphrase outside the dictionary or a synonym of this sense.
 if(context&&!labels.includes(result.gloss)&&!conflicts(result.gloss))return result;
 const selected=labels.includes(result.gloss)?result.gloss:labels.find(l=>!conflicts(l));
 return selected?{gloss:selected,provider:'KRDICT-ko'}:result;
}
