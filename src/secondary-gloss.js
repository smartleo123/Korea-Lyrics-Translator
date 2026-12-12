import dictionary from './wiktionary.json' with {type:'json'};
import {phraseEvidence} from './sense-selection.js';

const posNames={NNG:'noun',NNP:'noun',VV:'verb',VA:'adj',MAG:'adv',MM:'det',NP:'pron',NR:'num',IC:'intj'};

export function secondaryGloss(lemma,pos,context,primary){
 const labels=dictionary.entries[lemma]?.[posNames[pos]];
 if(!labels||!context||!primary||phraseEvidence(primary,context)>=102)return '';
 const matches=labels.filter(label=>phraseEvidence(label,context)>=102);
 if(matches.length!==1)return '';
 const [candidate]=matches;
 if(phraseEvidence(primary,context)>=100&&!candidate.includes(primary))return '';
 return candidate;
}

// A short translation may use just one half of an attested two-character
// synonym. Require the main gloss as the other half and an adjacent noun.
export function linkedSecondaryGloss(lemma,pos,context,primary,anchor){
 if(pos!=='VV'||!anchor||primary?.length!==1||!context||phraseEvidence(primary,context))return '';
 const labels=dictionary.entries[lemma]?.verb||[];
 const objects=dictionary.entries[anchor]?.noun||[];
 const matches=labels.filter(l=>l.length===2&&l.endsWith(primary)&&
  objects.some(noun=>context.includes(l[0]+noun)));
 return matches.length===1?matches[0]:'';
}
