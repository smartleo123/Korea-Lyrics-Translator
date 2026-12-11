import {KiwiBuilder} from 'kiwi-nlp';
import wasm from 'kiwi-nlp/dist/kiwi-wasm.wasm?url';
import {MODEL_FILES,normalizeKiwiTokens} from './kiwi-adapter.js';
let kiwi;
const cache=new Map();
self.onmessage=async({data})=>{
 try{
  if(data.type==='init'){
   const builder=await KiwiBuilder.create(wasm);
   const modelFiles=Object.fromEntries(MODEL_FILES.map(name=>[name,new URL(name,data.base).href]));
   kiwi=await builder.build({modelFiles,modelType:'cong'});
   self.postMessage({id:data.id,ready:true});
  }else{
   if(!kiwi)throw Error('Kiwi not ready');
   const rows=data.lines.map(source=>{
    if(!cache.has(source)){
     const tokens=normalizeKiwiTokens(source,kiwi.tokenize(source));
     if(cache.size>=256)cache.delete(cache.keys().next().value);
     cache.set(source,tokens);
    }
    return cache.get(source);
   });
   self.postMessage({id:data.id,rows});
  }
 }catch(error){self.postMessage({id:data.id,error:String(error)});}
};
