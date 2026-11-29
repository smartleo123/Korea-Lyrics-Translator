import {readFileSync} from 'node:fs';
const [a,b]=process.argv.slice(2).map(p=>JSON.parse(readFileSync(p,'utf8')));
const index=report=>new Map(report.rows.flatMap(r=>(r.lineMetrics||[]).map(l=>[r.id+':'+r.trackId+':'+l.hash,l])));
const old=index(a),next=index(b);
const matched=[...old].filter(([k,v])=>next.has(k)&&v.preserved&&next.get(k).preserved);
const stats=(entries)=>{const words=entries.reduce((s,l)=>s+l.words,0),glossed=entries.reduce((s,l)=>s+l.glossed,0);return {lines:entries.length,words,glossed,coverage:words?glossed/words:null,translated:entries.filter(l=>l.translated).length};};
console.log(JSON.stringify({matched:matched.length,oldTotal:old.size,newTotal:next.size,old:stats(matched.map(([k,v])=>v)),new:stats(matched.map(([k])=>next.get(k))),segmentationChanged:matched.filter(([k,v])=>v.words!==next.get(k).words).length,metric:'paired identical source-line coverage; not semantic accuracy'},null,2));
if(!matched.length)process.exitCode=1;
