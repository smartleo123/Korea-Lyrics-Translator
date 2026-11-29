// Generic Korean-only features. No Chinese reference, lemma ID or song ID
// enters the model. Weak labels are used only by the offline trainer.
import {koreanEvidence,validSense} from './korean-sense.js';
import {senseOptions} from './sense-selection.js';
export const FEATURE_NAMES=['dictionaryOrder','posMatch','definitionOverlap','exampleOverlap','combinedOverlap','rootCoverage','exactCollocation'];
const POS={NNG:'명사',NNP:'명사',NNB:'의존 명사',VV:'동사',VA:'형용사',MAG:'부사',MM:'관형사',NP:'대명사',NR:'수사',IC:'감탄사'};
const words=s=>String(s||'').match(/[가-힣]+/gu)||[];
const clamp=x=>Math.min(1,Math.max(0,x));
export function buildRankCandidates(translations,core,lemma,source,convert,{pos,roots=[]}={}){
 if(!Array.isArray(translations)||!Array.isArray(core)||translations.length!==core.length||!core.every((e,i)=>Array.isArray(e.s)&&Array.isArray(translations[i])&&e.s.length===translations[i].length))return [];
 const all=core.flatMap(e=>e.s),out=[];
 const root=lemma.endsWith('다')?lemma.slice(0,-1):lemma;
 const contextRoots=[...new Set(roots.filter(w=>w&&w!==root&&w!==lemma))];
 const sourceWords=words(source).filter(w=>!w.startsWith(root));
 for(let i=0;i<core.length;i++)for(let j=0;j<core[i].s.length;j++){
  const s=core[i].s[j],row=translations[i][j];
  if(!Array.isArray(row)||typeof row[0]!=='string')continue;
  const labels=senseOptions(row[0]).map(convert).filter(l=>validSense(l)&&l.length<=32&&/[㐀-鿿]/u.test(l));
  if(!labels.length)continue;
  const examples=Array.isArray(s.ex)?s.ex:[],exWords=words(examples.join(' '));
  const dictWords=words([s.d,...examples].join(' '));
  const definition=koreanEvidence(source,lemma,{d:s.d,ex:[]},[],contextRoots);
  const example=koreanEvidence(source,lemma,{d:'',ex:examples},[],contextRoots);
  const combined=koreanEvidence(source,lemma,s,all,contextRoots);
  out.push({id:i+':'+j,labels,koreanDefinition:String(s.d||''),koreanExamples:examples.filter(x=>typeof x==='string').slice(0,5),features:[
   1/(1+i+j),POS[pos]&&core[i].p===POS[pos]?1:0,
   clamp(definition/12),clamp(example/12),clamp(combined/8),
   contextRoots.length?contextRoots.filter(r=>dictWords.some(w=>w.startsWith(r))).length/contextRoots.length:0,
   sourceWords.length?sourceWords.filter(w=>exWords.includes(w)).length/sourceWords.length:0
  ]});
 }
 return out;
}
export function rankByWeights(candidates,weights){
 if(!Array.isArray(weights)||weights.length!==FEATURE_NAMES.length||!weights.every(Number.isFinite))return null;
 let best=null,score=-Infinity,second=-Infinity;
 for(const c of candidates){
  const s=c.features.reduce((v,x,i)=>v+x*weights[i],0);
  if(s>score){second=score;score=s;best=c;}else if(s>second)second=s;
 }
 return best?{...best,margin:Number.isFinite(second)?score-second:null}:null;
}
