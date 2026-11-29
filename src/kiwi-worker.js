import {KiwiBuilder} from 'kiwi-nlp';
import wasm from 'kiwi-nlp/dist/kiwi-wasm.wasm?url';
import {MODEL_FILES,normalizeKiwiTokens} from './kiwi-adapter.js';
let kiwi;
self.onmessage=async({data})=>{
 try{
  if(data.type==='init'){
   const builder=await KiwiBuilder.create(wasm);
   const modelFiles=Object.fromEntries(MODEL_FILES.map(name=>[name,new URL(name,data.base).href]));
   kiwi=await builder.build({modelFiles,modelType:'cong'});
   self.postMessage({id:data.id,ready:true});
  }else{
   if(!kiwi)throw Error('Kiwi not ready');
   const rows=data.lines.map(source=>normalizeKiwiTokens(source,kiwi.tokenize(source)));
   self.postMessage({id:data.id,rows});
  }
 }catch(error){self.postMessage({id:data.id,error:String(error)});}
};
