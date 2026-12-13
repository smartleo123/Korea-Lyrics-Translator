import {posMap} from './korean-sense.js';
import {phraseEvidence} from './sense-selection.js';

export function e5Candidate(part,context=''){
 const e=part?.dictionaryEvidence;
 if(!e?.source||!Array.isArray(e.senses)||!e.lemma||!part.gloss||part.source==='custom'||part.source==='grammar-evidence'||
    part.unverifiedGloss||part.idiom?.show||part.semantic||part.type==='loan'||e.frame?.continued||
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
 const task={query:'query: '+e.lemma+' | '+source,passages:senses.map(s=>
  'passage: '+e.lemma+' | '+s.definition+' '+(s.examples?.[0]||''))};
 const matched=senses.filter(s=>s.labels.includes(part.gloss));
 return {task,senses,labels,matched,original:part.gloss};
}

// These margins are cosine gaps, not probabilities. Require more evidence
// before displacing an unambiguous translation than a shared label.
export function e5Decision(candidate,scores){
 const {senses,labels,matched}=candidate;
 if(!Array.isArray(scores)||scores.length!==senses.length||
    !scores.every(v=>Number.isFinite(v)&&Math.abs(v)<=1.00001))return null;
 const [top,next]=[...scores].sort((a,b)=>b-a);
 const i=scores.indexOf(top),sense=senses[i],gloss=labels[i];
 if(!gloss||top-next<(matched.length===1 ? .03 : .015)||gloss===candidate.original)return null;
 return {id:sense.id,gloss,description:sense.description,reason:'e5',cues:[],
  figurative:Boolean(sense.definition.includes('(비유적으로)')||/^[(（]喻義[)）]/u.test(sense.description))};
}
