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
