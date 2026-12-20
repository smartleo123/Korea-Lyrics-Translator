import {e5Candidate,tunedDecision} from './e5-sense.js';
import {inferE5} from './e5-client.js';

export function bindE5Controls(redraw){
 const panel=document.getElementById('e5Tools'),button=document.getElementById('e5Run');
 const note=document.getElementById('e5Status');
 const initial=note.textContent;
 let pending=null,enabled=false,cache=null,tasks=new Map();
 function cancel(){
  pending?.abort();
  pending=null;
 }
 function reset(){
  cancel();
  enabled=false;
  cache=null;
  tasks.clear();
  note.textContent=initial;
  button.textContent='啟用 E5 選義';
  panel.hidden=true;
 }
 function update(lines,translations){
  let changed=0;
  tasks=new Map();
  const result=lines.map((parts,i)=>parts.map(part=>{
   // Only remove this layer. Existing dictionary, idiom and custom readings survive.
   if(part.semantic?.reason==='e5'){
    part={...part};
    if(part.semantic.previous)part.semantic=part.semantic.previous;
    else delete part.semantic;
   }
   const c=e5Candidate(part,translations[i]?.text);
   if(!c)return part;
   const key=JSON.stringify(c.task);
   tasks.set(key,c.task);
   if(!enabled||!cache?.has(key))return part;
   const decision=tunedDecision(c,cache.get(key));
   if(!decision)return part;
   changed++;
   return {...part,semantic:part.semantic?{...decision,previous:part.semantic}:decision};
  }));
  panel.hidden=!pending&&!tasks.size;
  if(cache&&!pending){
   button.textContent=enabled?'還原一般選義':'顯示 E5 選義';
   note.textContent=enabled?(changed?'已調整 '+changed+' 處，點選標註可查看原詞義。':'語意差距不足或原選義相同，保留原標註。'):'已還原一般選義。';
  }
  return result;
 }
 button.onclick=async()=>{
  if(pending){
   cancel();
   button.textContent='啟用 E5 選義';
   note.textContent='已取消，保留原標註。'+initial;
   return;
  }
  if(cache){
   enabled=!enabled;
   redraw();
   return;
  }
  if(!tasks.size)return;
  const controller=new AbortController();
  pending=controller;
  const batch=[...tasks];
  button.textContent='取消 E5 分析';
  note.textContent='正在載入本機模型…';
  try{
   const scores=await inferE5(batch.map(([,task])=>task),controller.signal,({loaded,done,total})=>{
    if(controller===pending)note.textContent=loaded?'已讀取 '+Math.round(loaded/1e6)+' MB，正在準備模型…':'分析語境 '+done+' / '+total;
   });
   if(pending!==controller)return;
   cache=new Map(batch.map(([key],i)=>[key,scores[i]]));
   pending=null;
   enabled=true;
   redraw();
  }catch{
   if(pending!==controller)return;
   pending=null;
   button.textContent='重試 E5 選義';
   note.textContent='模型載入或分析失敗，保留原標註。'+initial;
  }
 };
 return {reset,update};
}
