// Experimental occurrence-local ranker. Only attested dictionary labels; no gold answer input.
export function localizedRoots(source,lemma,tokens=[],targetStart){
 const predicate=/^(VV|VA|VX)$/;
 const sorted=tokens.filter(t=>Number.isInteger(t.start)&&Number.isInteger(t.end)&&t.end>t.start).slice().sort((a,b)=>a.start-b.start||a.end-b.end);
 const targets=sorted.filter(t=>/^(NNG|NNP|NNB|VV|VA|VX|MAG|MM|NP|NR|IC)$/.test(t.pos)&&(predicate.test(t.pos)?lemma.endsWith('다')&&t.text===lemma.slice(0,-1):t.text===lemma));
 const target=Number.isInteger(targetStart)?targets.find(t=>t.start===targetStart):targets.length===1?targets[0]:null;
 if(!target)return null;
 const boundary=t=>/^(SF|SP|EC|EF)$/.test(t.pos);
 const left=sorted.filter(t=>t.end<=target.start&&boundary(t)).at(-1)?.end??0;
 const right=sorted.find(t=>t.start>=target.end&&boundary(t))?.start??Infinity;
 return [...new Set(sorted.filter(t=>t.start>=left&&t.end<=right&&t!==target&&t.text!==target.text&&/^(NNG|NNP|VV|VA|MAG|NP)$/.test(t.pos)&&/^[가-힣]+$/u.test(t.text)).map(t=>t.text))];
}

export function rankOccurrenceSenses(translations,core,lemma,source,convert,context,baseline,phraseEvidence,senseOptions,{pos,tokens=[],targetStart}={}){
 if(!Array.isArray(translations)||!Array.isArray(core)||translations.length!==core.length||!core.every((e,i)=>Array.isArray(e.s)&&Array.isArray(translations[i])&&e.s.length===translations[i].length))return {gloss:baseline,reason:'unaligned'};
 const roots=localizedRoots(source,lemma,tokens,targetStart);
 if(roots===null)return {gloss:baseline,reason:'ambiguous-target'};
 const posMap={NNG:'명사',NNP:'명사',NNB:'의존 명사',VV:'동사',VA:'형용사',MAG:'부사',MM:'관형사',NP:'대명사',NR:'수사',IC:'감탄사'};
 const zh=String(context||'').normalize('NFKC');
 const segments=new Set(typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('zh-Hant',{granularity:'word'}).segment(zh)].filter(x=>x.isWordLike).map(x=>x.segment):[]);
 const koWords=s=>String(s||'').match(/[가-힣]+/gu)||[];
 const valid=s=>typeof s==='string'&&s.length<=32&&/[㐀-鿿]/u.test(s)&&!/(?:無對應詞彙|无对应词汇|未找到翻譯|無法翻譯)/u.test(s);
 const rootMatch=(words,root)=>words.some(w=>w===root||(root.length>=2&&w.startsWith(root))||(root.length===1&&w.length===2&&w.startsWith(root)&&/[을를이가은는에의도와과]/u.test(w[1])));
 const entries=[];
 for(let i=0;i<core.length;i++)for(let j=0;j<core[i].s.length;j++){
  const row=translations[i][j],s=core[i].s[j];
  if(!Array.isArray(row)||typeof row[0]!=='string')continue;
  const labels=[...new Set(senseOptions(row[0]).map(convert).filter(valid))];
  if(!labels.length)continue;
  entries.push({labels,definition:convert(row[1]||''),words:koWords([s?.d,...(Array.isArray(s?.ex)?s.ex:[])].join(' ')),pos:core[i].p});
 }
 if(!entries.length)return {gloss:baseline,reason:'no-candidates'};
 const match=l=>{const hit=phraseEvidence(l,zh);return hit>=102?4:hit===101?(segments.has(l)?1:0):hit>0?0.35:0;};
 const baselineAnchor=match(baseline);
 // Preserve an existing multi-character literal anchor; this candidate is deliberately conservative.
 if(baselineAnchor===4)return {gloss:baseline,reason:'protected-literal'};
 const grams=s=>new Set((String(s).match(/[㐀-鿿]+/gu)||[]).flatMap(w=>Array.from({length:Math.max(0,w.length-1)},(_,i)=>w.slice(i,i+2))));
 const reference=grams(zh),definitions=entries.map(e=>grams(e.definition));
 const scored=entries.map((e,i)=>{
  const local=roots.reduce((n,r)=>{if(!rootMatch(e.words,r))return n;const df=entries.filter(o=>rootMatch(o.words,r)).length;return n+(df<entries.length?1/df:0);},0);
  const definition=[...definitions[i]].reduce((n,g)=>{if(!reference.has(g))return n;const df=definitions.filter(d=>d.has(g)).length;return n+(df<entries.length?1/df:0);},0);
  const display=e.labels.map(label=>({label,anchor:match(label)})).sort((a,b)=>b.anchor-a.anchor||Number(b.label===baseline)-Number(a.label===baseline))[0];
  const posMatch=!!posMap[pos]&&e.pos===posMap[pos];
  return {...display,local,definition,posMatch,score:display.anchor+Math.min(local,3)*1.5+Math.min(definition,3)*0.6+(posMatch?0.75:0)+(e.labels.includes(baseline)?0.4:0),containsBaseline:e.labels.includes(baseline)};
 }).sort((a,b)=>b.score-a.score);
 const winner=scored[0],old=scored.filter(e=>e.containsBaseline).sort((a,b)=>b.score-a.score)[0];
 if(winner.containsBaseline)return {gloss:baseline,reason:'same-sense'};
 const margin=winner.score-Math.max(old?.score??0,scored[1]?.score??0);
 const corroborated=winner.local>0&&(winner.definition>0||winner.posMatch||winner.anchor>0);
 if(margin>=0.9&&(winner.anchor===4||corroborated))return {gloss:winner.label,reason:'corroborated',margin};
 return {gloss:baseline,reason:'insufficient-evidence',margin};
}
