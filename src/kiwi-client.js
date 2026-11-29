let worker=null,ready=null,serial=0;
function request(data,timeout){
 return new Promise((resolve,reject)=>{
  const target=worker,id=++serial;
  const cleanup=()=>{clearTimeout(timer);target.removeEventListener('message',message);target.removeEventListener('error',error);};
  const message=event=>{if(event.data.id!==id)return;cleanup();event.data.error?reject(Error(event.data.error)):resolve(event.data);};
  const error=event=>{cleanup();reject(Error(event.message||'Kiwi worker error'));};
  const timer=setTimeout(()=>{cleanup();reject(Error('Kiwi timeout'));},timeout);
  target.addEventListener('message',message);target.addEventListener('error',error);
  target.postMessage({...data,id});
 });
}
export async function analyzeWithKiwi(lines){
 try{
  if(!ready){
   worker=new Worker(new URL('./kiwi-worker.js',import.meta.url),{type:'module'});
   ready=request({type:'init',base:new URL(import.meta.env.BASE_URL+'kiwi-model/',document.baseURI).href},90000);
  }
  await ready;
  const result=await request({type:'analyze',lines},15000);
  return result.rows;
 }catch(error){
  worker?.terminate();worker=null;ready=null;throw error;
 }
}
