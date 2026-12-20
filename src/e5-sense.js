import {exampleFeatures} from './example-features.js';
import {validScoreRow} from './e5-projection.js';
import weights from './e5-weights.json' with {type:'json'};
import {posMap} from './korean-sense.js';
import {phraseEvidence} from './sense-selection.js';

export function e5Task(lemma,source,senses){
 return {query:'query: '+lemma+' | '+source.trim().replace(/\s+/gu,' '),passages:senses.map(s=>
  'passage: '+lemma+' | '+s.definition+' '+(s.examples?.[0]||''))};
}

export function e5Candidate(part,context=''){
 const e=part?.dictionaryEvidence;
 // A dictionary flag describes the current sense. Without independent
 // contextual cues it does not establish that this occurrence is figurative.
 const tag=part?.semantic;
 const tentative=!context?.trim()&&tag?.figurative&&!tag.reason&&
  tag.cues?.length===0&&tag.gloss===part.gloss;
 if(!e?.source||!Array.isArray(e.senses)||!e.lemma||!part.gloss||part.source==='custom'||part.source==='grammar-evidence'||
    part.unverifiedGloss||part.idiom?.show||(tag&&!tentative)||part.type==='loan'||e.frame?.continued||
    e.preference?.strong||e.fragment||part.translationSource?.startsWith('Wiktionary'))return null;
 const pos=posMap[e.pos]||(e.hanja?'명사':null);
 if(!['명사','동사','형용사'].includes(pos))return null;
 const senses=e.senses.filter(s=>s.pos===pos);
 if(senses.length<2||senses.length>16||senses.some(s=>!s.definition))return null;
 const text=context&&e.normalize?e.normalize(context):context;
 if(text&&(phraseEvidence(part.gloss,text)||senses.some(s=>s.labels.some(l=>phraseEvidence(l,text)>=102))))return null;
 const source=e.source.trim().replace(/\s+/gu,' ');
 if(!source.includes(' ')||source.length>150)return null;
 const labels=senses.map(s=>s.labels.find(l=>/^[㐀-鿿]{1,10}$/u.test(l)&&!e.senses.some(o=>o!==s&&o.labels.includes(l))));
 if(!labels.some(l=>l&&l!==part.gloss))return null;
 const task=e5Task(e.lemma,source,senses);
 const matched=senses.filter(s=>s.labels.includes(part.gloss));
 return {task,lemma:e.lemma,source,senses,labels,matched,original:part.gloss};
}

// These margins are cosine gaps, not probabilities. Require more evidence
// before displacing an unambiguous translation than a shared label.
export function e5Decision(candidate,scores){
 const {senses,matched}=candidate;
 if(!Array.isArray(scores)||scores.length!==senses.length||
    !scores.every(v=>Number.isFinite(v)&&Math.abs(v)<=1.00001))return null;
 return select(candidate,scores,matched.length===1 ? .03 : .015);
}

function select(candidate,scores,margin){
 const {senses,labels}=candidate;
 const [top,next]=[...scores].sort((a,b)=>b-a);
 const i=scores.indexOf(top),sense=senses[i],gloss=labels[i];
 if(!gloss||top-next<margin||gloss===candidate.original)return null;
 return {id:sense.id,gloss,description:sense.description,reason:'e5',cues:[],
  figurative:Boolean(sense.definition.includes('(비유적으로)')||/^[(（]喻義[)）]/u.test(sense.description))};
}

// Use exactly the same example in the lexical and embedding channels.
export function e5Features(senses,lemma,source){
 const first=senses.map(s=>({...s,examples:s.examples?.slice(0,1)||[]}));
 return exampleFeatures(first,lemma,source).map(s=>s.features);
}

// A shared translation can already be correct for several senses. Require
// a contextual word, not just a common ending, before narrowing its meaning.
function corroborated({senses,lemma,source,matched},winner){
 const words=source.match(/[가-힣]+/gu)||[];
 if(winner.pos==='동사'&&winner.pattern&&matched.some(s=>/\d[을를]/u.test(s.pattern))&&
    !/\d[을를]/u.test(winner.pattern)){
  const root=lemma.slice(0,-1);
  if(words.some((word,i)=>i>0&&word.startsWith(root)&&/.[을를]$/u.test(words[i-1])))return false;
 }
 if(words.length<3)return false;
 if(matched.length<2)return true;
 const related=senses.filter(s=>s===winner||(winner.entryId&&s.entryId===winner.entryId&&
  s.labels.some(l=>winner.labels.includes(l))));
 const support=exampleFeatures(related.map(s=>({...s,examples:s.examples||[]})),lemma,source);
 // Non-target word, two-syllable prefix, stem, or neighbouring word pair.
 return support.some(({features})=>{
  const definitionOffset=2*features.length/3;
  return [1,2,3,4,7,15,24,26].some(i=>features[i]||features[definitionOffset+i]);
 });
}

export function tunedDecision(candidate,row,lexical=weights.lexical){
 const {senses,matched,lemma,source}=candidate;
 if(!validScoreRow(row,senses.length))return null;
 const features=e5Features(senses,lemma,source);
 const logits=row.map(([,projection],i)=>
  lexical.reduce((score,w,j)=>score+w*features[i][j],projection));
 // The learned gap is in logits. Keep the previous cosine rule as a fallback
 // when the new head does not propose a confident, distinct, usable label.
 const decision=select(candidate,logits,matched.length===1 ? .8 : .4);
 if(decision&&corroborated(candidate,senses.find(s=>s.id===decision.id)))return {...decision,adapted:true};
 return e5Decision(candidate,row.map(([cosine])=>cosine));
}
