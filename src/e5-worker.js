import {scoreProjection} from './e5-projection.js';
import {createEncoder,scoreTasks,modelDirectory} from './e5-encoder.js';

// A short-lived worker owns all lyric text, embeddings and WASM memory.
self.onmessage=async({data:{base,tasks}})=>{
 try{
  const dir=new URL(modelDirectory,base);
  if(dir.origin!==self.location.origin)throw Error('Expected same-origin assets');
  let loaded=0;
  const encode=await createEncoder(async file=>{
   const res=await fetch(new URL(file,dir),{cache:'force-cache',redirect:'error'});
   if(!res.ok)throw Error('E5 download failed');
   const bytes=new Uint8Array(await res.arrayBuffer());
   loaded+=bytes.length;
   self.postMessage({loaded});
   return bytes;
  },dir);
  const scores=await scoreTasks(tasks,encode,(done,total)=>self.postMessage({done,total}),scoreProjection);
  self.postMessage({scores});
 }catch{
  self.postMessage({failed:true});
 }
};
