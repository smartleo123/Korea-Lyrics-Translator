// Optional, same-origin definition graph. Never send user text in this request.
export async function loadTopics(url,revision,fetcher=fetch){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),5000);
 try{
  const response=await fetcher(url,{signal:controller.signal});
  if(!response.ok)return null;
  const {revision:version,lexicon}=await response.json();
  if(version!==revision||!lexicon||typeof lexicon!=='object'||Array.isArray(lexicon))return null;
  for(const row of Object.values(lexicon)){
   if(!Array.isArray(row)||!Number.isInteger(row[0])||row[0]<1||row[0]>5||
    row.length>9||!row.slice(1).every(x=>typeof x==='string'&&/^[가-힣]+$/u.test(x)))return null;
  }
  return lexicon;
 }catch{return null;}
 finally{clearTimeout(timeout);}
}
