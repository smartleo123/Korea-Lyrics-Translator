// Korean lexical evidence from aligned KRDICT definitions and examples.
// No hand-written song answers. Require matching group/sense counts before pairing.
export const validSense=s=>typeof s==="string"&&!!s.trim()&&!/(?:無對應詞彙|无对应词汇|未找到翻譯|無法翻譯)/u.test(s);
const words=s=>String(s||"").match(/[가-힣]+/gu)||[];
const posMap={NNG:"명사",NNP:"명사",NNB:"의존 명사",VV:"동사",VA:"형용사",MAG:"부사",MM:"관형사",NP:"대명사",NR:"수사",IC:"감탄사"};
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
