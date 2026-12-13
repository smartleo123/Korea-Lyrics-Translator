export function inferE5(tasks,signal,onProgress){
 return new Promise((resolve,reject)=>{
  if(signal.aborted)return reject(signal.reason);
  const worker=new Worker(new URL('./e5-worker.js',import.meta.url),{type:'module'});
  let timer;
  function finish(error,scores){
   clearTimeout(timer);
   worker.terminate();
   signal.removeEventListener('abort',abort);
   if(error)reject(error);
   else resolve(scores);
  }
  const abort=()=>finish(signal.reason);
  const fail=()=>finish(Error('E5 unavailable'));
  const watchdog=()=>{
   clearTimeout(timer);
   timer=setTimeout(fail,90000);
  };
  signal.addEventListener('abort',abort,{once:true});
  worker.onerror=worker.onmessageerror=fail;
  worker.onmessage=({data})=>{
   if(data.failed)return fail();
   if(data.scores){
    if(!Array.isArray(data.scores)||data.scores.length!==tasks.length||
       data.scores.some((row,i)=>!Array.isArray(row)||row.length!==tasks[i].passages.length||
          !row.every(x=>Number.isFinite(x)&&Math.abs(x)<=1.00001)))return fail();
    return finish(null,data.scores);
   }
   watchdog();
   onProgress(data);
  };
  watchdog();
  try{worker.postMessage({base:document.baseURI,tasks});}catch{fail();}
 });
}
