import {createHash} from 'node:crypto';
const normalized=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const hash=s=>createHash('sha256').update(s).digest('hex');
// Select a contiguous window in one stanza. Never join lyrics that were
// separated in the original song; keep repeated lines where they occur.
export function orderedSample(lyrics,songId,limit,seen=new Set()){
 const windows=[];
 let run=[];
 function flush(){
  for(let i=0;i<run.length;i++){
   const lines=run.slice(i,i+limit);
   windows.push({lines,key:hash(songId+'\n'+lines.join('\n'))});
  }
  run=[];
 }
 const lines=lyrics.split(/\r?\n/).map(x=>x.trim());
 for(const line of lines){
  if(!/[가-힣]/u.test(line)||line.length<4||line.length>120||seen.has(normalized(line)))flush();
  else run.push(line);
 }
 flush();
 windows.sort((a,b)=>b.lines.length-a.lines.length||a.key.localeCompare(b.key));
 return windows[0]?.lines||[];
}
