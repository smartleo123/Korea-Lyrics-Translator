// Conservative source-aware candidate selection, experimental only.
export function chooseExpandedSense(primary,secondary,context,baseline,pos){
 const allowed={NNG:['noun'],NNP:['noun','name'],NNB:['noun'],VV:['verb'],VA:['adj','verb'],MAG:['adv'],MM:['det'],NP:['pron'],NR:['num'],IC:['intj']}[pos];
 const clauses=String(context||'').split(/[\p{P}\p{S}\r\n]+/u);
 const literal=s=>s.length>=2&&clauses.some(c=>c.includes(s));
 if(literal(baseline||''))return {gloss:baseline,reason:'protected-primary'};
 const known=new Set(primary);
 const found=new Map();
 for(const row of secondary){
  if(!allowed||!allowed.includes(row.pos)||known.has(row.label)||!literal(row.label))continue;
  if(!found.has(row.label))found.set(row.label,new Set());
  found.get(row.label).add(row.source);
 }
 if(found.size===1)return {gloss:[...found.keys()][0],reason:'unique-pos-compatible'};
 return {gloss:baseline,reason:found.size?'competing-secondary':'no-evidence'};
}
