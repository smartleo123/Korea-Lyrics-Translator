// Dictionary lookup based on attested Garu morphemes, never suffix guessing.
// Preserve original Korean surfaces; lemmas are only lookup keys for glosses.
const LEXICAL=/^(?:VV|VA|VX|NNG|NNP|XR|NP|NR|NNB|MAG|MAJ|MM|IC)$/;
const PREDICATE=/^(?:VV|VA|VX)$/;
const NOMINAL=/^(?:NNG|NNP|XR)$/;
const GRAMMATICAL=/^(?:J|E|S|XSN|VCP|VCN|EP)/;

const hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
const glossaryValue=(glossary,key)=>glossary&&hasOwn(glossary,key)&&typeof glossary[key]==="string"?glossary[key]:"";
export function lemmaFromMorphs(surface,morphs,glossary){
 if(!/^[가-힣]+$/u.test(surface)||!Array.isArray(morphs)||!morphs.length)return null;
 const lexical=morphs.filter(m=>LEXICAL.test(m.pos||"")&&/^[가-힣]+$/u.test(m.text||""));
 const other=morphs.filter(m=>!LEXICAL.test(m.pos||""));
 if(lexical.length===1&&other.every(m=>GRAMMATICAL.test(m.pos||"")||m.pos==="")){
  const root=lexical[0],lemma=PREDICATE.test(root.pos)?(root.text.endsWith("다")?root.text:root.text+"다"):root.text;
  if(NOMINAL.test(root.pos)&&!surface.startsWith(root.text))return null;
  return {lemma,gloss:glossaryValue(glossary,lemma),source:"garu-lemma"};
 }
 // Productive auxiliary constructions: preserve the lexical predicate rather
 // than translating the auxiliary as an unrelated standalone homograph.
 if(lexical.length>1&&/^(VV|VA)$/.test(lexical[0].pos)&&
    lexical.slice(1).every(m=>m.pos==="VX")&&
    other.every(m=>/^(E|EP)/.test(m.pos||""))){
  const root=lexical[0].text;
  const lemma=root.endsWith("다")?root:root+"다";
  return {lemma,gloss:glossaryValue(glossary,lemma),source:"garu-lemma"};
 }
 // An attested prefix belongs to the noun. Keep particles outside the
 // lookup key and require an exact surface prefix, never a guessed stem.
 if(morphs[0]?.pos==="XPN"&&morphs[1]?.pos==="NNG"&&
    morphs.slice(2).every(m=>/^J/.test(m.pos))){
  const lemma=morphs[0].text+morphs[1].text;
  if(surface.startsWith(lemma))return {lemma,gloss:glossaryValue(glossary,lemma),source:"garu-compound"};
 }
 // Compound nominal roots, optionally followed by a case particle:
 // e.g. 손+끝+으로 -> dictionary headword 손끝.
 // Only use contiguous Garu-attested nouns, never reconstruct syllables.
 if(lexical.length>1&&lexical.every(m=>NOMINAL.test(m.pos))&&
    other.every(m=>GRAMMATICAL.test(m.pos||"")||m.pos==="")){
  const lemma=lexical.map(m=>m.text).join("");
  if(surface.startsWith(lemma))
   return {lemma,gloss:glossaryValue(glossary,lemma),source:"garu-compound"};
 }
 // A tagged adverb can retain its meaning through the adverbial 하 + 게.
 // Require all three morphemes and their exact surface, including the ending.
 if(morphs.length===3&&morphs[0].pos==="MAG"&&morphs[1].pos==="XSA"&&
    morphs[1].text==="하"&&morphs[2].pos==="EC"&&morphs[2].text==="게"&&
    surface===morphs[0].text+"하게"){
  const lemma=morphs[0].text;
  return {lemma,gloss:glossaryValue(glossary,lemma),source:"garu-lemma"};
 }
 // Nominal stem + derivational 하 + verbal/adjectival ending (e.g. 행복하다).
 // Only accept a lemma present in the dictionary; never synthesize a gloss.
 if(lexical.length===1&&NOMINAL.test(lexical[0].pos)){
  const deriv=other.filter(m=>m.pos==="XSV"||m.pos==="XSA");
  if(deriv.length===1&&deriv[0].text==="하"&&other.every(m=>m===deriv[0]||GRAMMATICAL.test(m.pos||""))){
   const lemma=lexical[0].text+"하다";
   return {lemma,gloss:glossaryValue(glossary,lemma),source:"garu-lemma",pos:deriv[0].pos==="XSV"?"VV":"VA"};
  }
 }
 return null;
}
export function applyGaruLemmaGlosses(parts,tokens,glossary){
 const out=[];let offset=0;
 for(const part of parts){
  const start=offset,end=start+[...part.text].length;
  offset=end;
  if(part.derivedLemma||part.source==="custom"||part.source==="grammar-evidence"||part.source==="grammar"||!["native","unknown","ambiguous"].includes(part.type)){
   out.push(part);continue;
  }
  // Garu offsets count Unicode code points; use the unmodified surface positions.
  const morphs=(tokens||[]).filter(t=>Number.isInteger(t.start)&&Number.isInteger(t.end)
   &&t.start>=start&&t.end<=end&&t.start<t.end);
  const found=lemmaFromMorphs(part.text,morphs,glossary);
  out.push(found?{...part,lemma:found.lemma,lexicalPos:found.pos||morphs.find(m=>LEXICAL.test(m.pos||""))?.pos,
   ...(!part.gloss&&found.gloss&&part.type!=="ambiguous"?{gloss:found.gloss,translationSource:found.source}:{})}:part);
 }
 return out;
}
