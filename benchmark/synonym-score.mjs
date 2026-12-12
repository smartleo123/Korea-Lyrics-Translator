// Exact-match is primary. A separate counter allows only synonyms uniquely
// owned by the same KRDICT sense. No substrings or fuzzy character matches.
const normalize=label=>String(label||'').normalize('NFC').trim();
export function labelMatch(senses,accepted,output){
 const label=normalize(output),targets=new Set(accepted.map(normalize).filter(Boolean));
 if(!label)return 'missing';
 if(targets.has(label))return 'exact';
 const owners=senses.filter(s=>s.labels.some(l=>targets.has(normalize(l))));
 if(owners.length!==1)return 'unresolved';
 const possible=senses.filter(s=>s.labels.some(l=>normalize(l)===label));
 if(possible.length!==1)return 'unresolved';
 return possible[0]===owners[0]?'synonym':'other';
}
