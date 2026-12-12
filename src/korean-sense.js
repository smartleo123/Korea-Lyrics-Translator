// Korean lexical evidence from aligned KRDICT definitions and examples.
// No hand-written song answers. Require matching group/sense counts before pairing.
export const validSense=s=>typeof s==="string"&&!!s.trim()&&!/(?:無對應詞彙|无对应词汇|未找到翻譯|無法翻譯)/u.test(s);
const words=s=>String(s||"").match(/[가-힣]+/gu)||[];
export const posMap={NNG:"명사",NNP:"명사",NNB:"의존 명사",VV:"동사",VA:"형용사",MAG:"부사",MM:"관형사",NP:"대명사",NR:"수사",IC:"감탄사"};
export function koreanEvidence(source,lemma,sense,allSenses=[],roots=[]){
 const root=lemma.endsWith("다")?lemma.slice(0,-1):lemma;
 const terms=words(source).filter(w=>w.length>=2&&!w.startsWith(root));
 const lexicalRoots=roots.filter(w=>w&&w!==root&&w!==lemma);
 const text=[sense?.d,...(sense?.ex||[])].join(" ");
 const others=allSenses.filter(s=>s!==sense);
 let score=0;
 for(const term of new Set(terms)){
  // Two-syllable minimum; only leading overlap with Korean words.
  const prefix=term.slice(0,2);
  if(!words(text).some(w=>w.startsWith(prefix)))continue;
  const common=others.filter(s=>words([s.d,...(s.ex||[])].join(" ")).some(w=>w.startsWith(prefix))).length;
  score+=Math.min(4,term.length)/(1+common);
 }
 for(const stem of new Set(lexicalRoots)){
  if(!words(text).some(w=>w.startsWith(stem)))continue;
  const common=others.filter(s=>words([s.d,...(s.ex||[])].join(" ")).some(w=>w.startsWith(stem))).length;
  score+=3/(1+common);
 }
 return score;
}
export function rankKoreanSenses(translations,core,lemma,source,convert,context,baseline,phraseEvidence,senseOptions,{pos,roots=[]}={}){
 if(!Array.isArray(translations)||!Array.isArray(core)||translations.length!==core.length||
    !core.every((entry,i)=>Array.isArray(entry.s)&&Array.isArray(translations[i])&&entry.s.length===translations[i].length))return baseline;
 const expected=posMap[pos];
 const eligible=core.map((e,i)=>i);
 // Unknown dictionary POS or analyzer disagreement: retain prior ranking.
 if(!eligible.length)return baseline;
 const all=eligible.flatMap(i=>core[i].s);
 let best=-Infinity,winner=baseline;
 for(const i of eligible)for(let j=0;j<core[i].s.length;j++){
  const row=translations[i][j];if(!Array.isArray(row)||typeof row[0]!=="string")continue;
  const labels=senseOptions(row[0]).map(convert).filter(x=>validSense(x)&&x.length<=32);
  const ko=koreanEvidence(source,lemma,core[i].s[j],all,roots);
  for(const label of labels){
   const zh=phraseEvidence(label,context);
   const definition=phraseEvidence(convert(row[1]||""),context);
   const reverseDefinition=phraseEvidence(context,convert(row[1]||""));
   // Preserve exact multi-character Chinese matches; Korean evidence
   // is principally a tie breaker or a fallback for absent Chinese clues.
   const rank=(zh>=100?200+zh:Math.max(zh,Math.max(definition,reverseDefinition)>=100?45:Math.max(definition,reverseDefinition)?5+Math.max(definition,reverseDefinition)/10:0))+Math.min(ko,6)*8+(label===baseline?4:0)+(expected&&core[i].p===expected?18:0);
   if(rank>best){best=rank;winner=label;}
  }
 }
 return winner;
}

// Candidate v2: compare discriminative definition evidence across all senses,
// rather than counting every common Chinese character as positive evidence.
// Keep labels attested; definitions are evidence, not automatically glosses.
const chineseRuns=s=>String(s||"").match(/[㐀-鿿]+/gu)||[];
const ngrams=(s,n)=>new Set(chineseRuns(s).flatMap(w=>Array.from({length:Math.max(0,w.length-n+1)},(_,i)=>w.slice(i,i+n))));
export function distinctDefinitionEvidence(definition,context,otherDefinitions=[]){
 const grams=ngrams(definition,2),ref=ngrams(context,2);
 const others=otherDefinitions.map(s=>ngrams(s,2));
 let score=0;
 for(const g of grams)if(ref.has(g)){
  const df=others.filter(set=>set.has(g)).length;
  score+=1/(1+df);
 }
 return Math.min(4,score);
}
export function rankDiscriminativeSenses(translations,core,lemma,source,convert,context,baseline,phraseEvidence,senseOptions,{pos,roots=[],tokens=[],useFrame=false}={}){
 if(!Array.isArray(translations)||!Array.isArray(core)||translations.length!==core.length||
    !core.every((entry,i)=>Array.isArray(entry.s)&&Array.isArray(translations[i])&&entry.s.length===translations[i].length))return baseline;
 const entries=[];
 for(let i=0;i<core.length;i++)for(let j=0;j<core[i].s.length;j++){
  const row=translations[i][j];if(!Array.isArray(row)||typeof row[0]!=="string")continue;
  const labels=senseOptions(row[0]).map(convert).filter(x=>validSense(x)&&x.length<=32&&/[㐀-鿿]/u.test(x));
  if(labels.length)entries.push({labels,definition:convert(row[1]||""),sense:core[i].s[j],pos:core[i].p});
 }
 if(!entries.length)return baseline;
 const all=entries.map(e=>e.sense);
 let best=-Infinity,winner=baseline;
 for(const e of entries){
  const distinctive=distinctDefinitionEvidence(e.definition,context,entries.filter(o=>o!==e).map(o=>o.definition));
  const ko=Math.min(6,koreanEvidence(source,lemma,e.sense,all,roots));
  const matches=e.labels.map(label=>({label,hit:phraseEvidence(label,context)}));
  // A multi-character exact label is a strong sense-level anchor. Single
  // characters may occur in an unrelated word; require corroboration.
  const strongest=Math.max(...matches.map(x=>x.hit>=102?120+x.hit: x.hit===101?24:x.hit));
  const rank=strongest+distinctive*20+ko*8+(posMap[pos]===e.pos?12:0)+(e.labels.includes(baseline)?3:0)+(useFrame?objectFrameEvidence(lemma,tokens,e.sense.ptn)*12:0);
  // Do not let the choice between synonymous display labels change sense rank.
  const label=matches.reduce((a,b)=>b.hit>a.hit?b:a).label;
  if(rank>best){best=rank;winner=label;}
 }
 return winner;
}

// Use only an explicit nearby object marker in the same predicate clause.
// An omitted object is normal in Korean lyrics and is never a negative signal.
export function objectFrameEvidence(lemma,tokens=[],pattern=""){
 if(typeof pattern!=="string"||!pattern)return 0;
 const root=lemma.endsWith("다")?lemma.slice(0,-1):lemma;
 const ordered=tokens.filter(t=>Number.isInteger(t.start)&&Number.isInteger(t.end)).slice().sort((a,b)=>a.start-b.start||a.end-b.end);
 const matches=ordered.filter(t=>t.text===root&&/^(VV|VA|VX)$/.test(t.pos));
 if(matches.length!==1)return 0;
 const target=matches[0],before=ordered.filter(t=>t.end<=target.start);
 let explicitObject=false;
 for(let i=before.length-1;i>=0;i--){
  const t=before[i];if(target.start-t.end>14||/^(VV|VA|VX|SF|SP|EC)$/.test(t.pos))break;
  if(t.pos==="JKO"){explicitObject=true;break;}
 }
 if(!explicitObject)return 0;
 return /[0-9]\s*(?:을|를)/u.test(pattern)?1:-1;
}
