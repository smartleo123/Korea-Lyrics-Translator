// Korean lexical evidence from aligned KRDICT definitions and examples.
// No hand-written song answers. Require matching group/sense counts before pairing.
const words=s=>String(s||"").match(/[가-힣]+/gu)||[];
export function koreanEvidence(source,lemma,sense,allSenses=[]){
 const root=lemma.endsWith("다")?lemma.slice(0,-1):lemma;
 const terms=words(source).filter(w=>w.length>=2&&!w.startsWith(root));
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
 return score;
}
export function rankKoreanSenses(translations,core,lemma,source,convert,context,baseline,phraseEvidence,senseOptions){
 if(!Array.isArray(translations)||!Array.isArray(core)||translations.length!==core.length||
    !core.every((entry,i)=>Array.isArray(entry.s)&&Array.isArray(translations[i])&&entry.s.length===translations[i].length))return baseline;
 const all=core.flatMap(e=>e.s);
 let best=0,winner=baseline;
 for(let i=0;i<core.length;i++)for(let j=0;j<core[i].s.length;j++){
  const row=translations[i][j];if(!Array.isArray(row)||typeof row[0]!=="string")continue;
  const labels=senseOptions(row[0]).map(convert).filter(x=>x&&x.length<=32);
  const ko=koreanEvidence(source,lemma,core[i].s[j],all);
  for(const label of labels){
   const zh=phraseEvidence(label,context);
   const definition=phraseEvidence(convert(row[1]||""),context);
   // Preserve exact multi-character Chinese matches; Korean evidence
   // is principally a tie breaker or a fallback for absent Chinese clues.
   const rank=(zh>=100?200+zh:Math.max(zh,definition>=100?45:definition?5+definition/10:0))+Math.min(ko,6)*8+(label===baseline?4:0);
   if(rank>best){best=rank;winner=label;}
  }
 }
 return winner;
}
