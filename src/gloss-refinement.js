import {secondaryGloss,linkedSecondaryGloss} from './secondary-gloss.js';
import data from './gloss-links.json' with {type:'json'};
import {phraseEvidence} from './sense-selection.js';

const phrases=new Set(data.phrases.split(' '));
const compounds=new Set(data.compounds.split(' '));
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh-Hant',{granularity:'word'}):null;

// Keep the anchor local to the analyzed predicate, never another clause
// or another occurrence of the same lemma.
export function predicateAnchor(lemma,pos,tokens=[]){
 if(!['VV','VA'].includes(pos)||!lemma?.endsWith('다'))return null;
 const targets=tokens.flatMap((t,i)=>t.pos===pos&&t.text===lemma.slice(0,-1)?[i]:[]);
 if(targets.length!==1)return null;
 let i=targets[0]-1;
 if(/^J(K[SOCB]|X)$/.test(tokens[i]?.pos))i--;
 return tokens[i]?.pos==='NNG'?tokens[i].text:'';
}

export function refineGloss(primary,context,{lemma,pos,senses=[],anchor,source=''}){
 if(!primary||!context||!pos||phraseEvidence(primary,context)>=102)return '';
 if(['VV','VA'].includes(pos)&&anchor==null)return '';
 const matches=new Set();
 const literal=phraseEvidence(primary,context)>=100;
 const add=label=>{
  if((!literal||label.includes(primary))&&phraseEvidence(label,context)>=102)matches.add(label);
 };
 if(anchor!=null){
  const links=data.links[lemma]?.[pos];
  for(const label of links?.['']||[])add(label);
  if(anchor)for(const label of links?.[anchor]||[])add(label);
 }
 const segments=segmenter?[...segmenter.segment(context)].filter(s=>s.isWordLike).map(s=>s.segment):[];
 // Only use an object-based paraphrase when it accounts for the entire
 // short subtitle. A longer sentence can contain unrelated objects.
 if(pos==='VV'&&anchor&&segments.length===1&&segments[0]===context&&
    data.objectsInDefinitions[lemma]?.[anchor]?.includes(context))add(context);
 for(const {labels,description=''} of senses){
  // Only join characters supported by a single dictionary sense, and
  // require a complete word independently attested elsewhere in KRDICT.
  if(labels.includes(primary)){
   for(const term of segments){
    if(term.length!==2||!compounds.has(term))continue;
    if([...term].every(c=>labels.includes(c))&&term[0]!==term[1])add(term);
    if(primary.length===2&&[...term].some((c,i)=>primary.includes(c)&&description.includes(term[1-i])&&
       labels.some(l=>l.length>1&&l.startsWith(c))&&labels.some(l=>l.length>1&&l.endsWith(c))&&
       labels.filter(l=>l.includes(c)).length>=2))add(term);
   }
   // A paraphrase must recur in other dictionary definitions or labels.
   // Require a shared stem plus a second clue within this very sense.
   if(!literal&&primary.length===2&&['VV','VA'].includes(pos)){
    for(const term of context.matchAll(/(?=([㐀-鿿]{2}))/gu)){
     const word=term[1];
     if(!phrases.has(word)||/[的不時了在有和以為或及而就與等可出入人]/u.test(word[1]))continue;
     const shared=labels.some(l=>l.length===2&&l.endsWith(word[1]));
     if(labels.length===1&&description.includes(word)&&primary.startsWith(word[1])&&
        !/[，。！？、]/u.test(context))add(word);
     if(shared&&labels.length>1&&description.split(word[0]).length>=3&&segments.includes(word))add(word);
    }
   }
   // An isolated verb can have a one-character synonym corroborated by
   // two separate alternatives from the same sense in other entries.
   if(!literal&&pos==='VV'&&primary.length===1&&anchor){
    for(const term of segments){
     const object=term.length===2&&data.links[lemma]?.VV?.[anchor]&&data.objects[anchor]?.includes(term[1]);
     if((term.length!==1&&!object)||!data.peers[primary]?.includes(term[0]))continue;
     if(labels.some(l=>l!==primary&&l.length===1&&data.peers[l]?.includes(term[0])))matches.add(term[0]);
    }
   }
   // Repeated Korean adverbs can have a repeated Chinese equivalent.
   if(pos==='MAG'&&/^([가-힣]+)\1$/u.test(lemma)){
    for(const c of new Set([...primary]))if(labels.filter(l=>l.includes(c)).length>=2)add(c+c);
   }
  }
  if(!literal&&pos==='VV'){
   // Simplified 干 and 蛰 need the definition to choose a Taiwanese reading.
   if(labels.includes('幹')&&/水分|乾燥|溼氣|濕氣/.test(description)&&segments.includes('乾'))matches.add('乾');
   if(labels.includes('蟄')&&/昆蟲|蜜蜂|毒針/.test(description)&&segments.includes('螫'))matches.add('螫');
  }
 }
 // A standalone content word supported by both the label and its
 // definition can identify a unique longer gloss. Do not extract fragments.
 if(!literal&&!matches.size&&['VV','VA'].includes(pos)){
  for(const [i,term] of segments.entries()){
   if(!/^[㐀-鿿]$/u.test(term)||!['非常','相當','十分','太','很','更','特別','極其'].includes(segments[i-1]))continue;
   const relevant=senses.filter(s=>s.labels.some(l=>l.includes(term)));
   if(relevant.length!==1||!relevant[0].description?.includes(term))continue;
   for(const label of relevant[0].labels)if(label.length===2&&label.endsWith(term))matches.add(label);
  }
 }
 // For nouns a distinctive Korean modifier and a Chinese clue must
 // independently converge on the same entry, never on different senses.
 if(!matches.size&&!literal&&pos==='NNG'&&senses.length>1&&source){
  // Compare only the onset and vowel of syllable three, so a variable
  // final consonant in an inflected modifier does not break the match.
  const cues=(source.match(/[가-힣]{3,}/gu)||[]).filter(w=>!w.startsWith(lemma))
   .map(w=>w.slice(0,3).normalize('NFD').replace(/[ᆨ-ᇂ]$/u,''));
  if(!cues.length)return '';
  const korean=senses.filter(s=>cues.some(c=>s.definition?.normalize("NFD").includes(c)));
  if(korean.length===1){
   const best=korean[0];
   const distinctive=[...context].some(c=>/[㐀-鿿]/u.test(c)&&!/[的人有在是了不為可這那]/u.test(c)&&
    best.description?.includes(c)&&!senses.some(s=>s!==best&&s.description?.includes(c)));
   if(distinctive&&best.labels[0]?.length>=2)matches.add(best.labels[0]);
  }
 }
 const candidate=matches.size===1?[...matches][0]:'';
 return candidate===primary?'':candidate;
}

// Return provenance together with the result so initial lookup and subtitle
// edits use the same precedence and never attribute a derived gloss to a lemma.
export function supplementGloss(primary,context,evidence){
 const secondary=secondaryGloss(evidence.lemma,evidence.pos,context,primary);
 if(secondary)return {gloss:secondary,provider:'Wiktionary'};
 const linked=linkedSecondaryGloss(evidence.lemma,evidence.pos,context,primary,evidence.anchor);
 if(linked)return {gloss:linked,provider:'Wiktionary-context'};
 const refined=refineGloss(primary,context,evidence);
 return refined?{gloss:refined,provider:'KRDICT-context'}:{gloss:primary,provider:'KRDICT'};
}
