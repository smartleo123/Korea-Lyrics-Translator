// Run the same ONNX graph and tokenizer in the browser worker and benchmarks.
import {Tokenizer} from '@huggingface/tokenizers';
import * as ort from 'onnxruntime-web/wasm';

export const modelDirectory='e5/761b726d/';
export const digests={
 'model_quantized.onnx':'f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193',
 'tokenizer.json':'0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39',
 'tokenizer_config.json':'a1d6bc8734a6f635dc158508bef000f8e2e5a759c7d92f984b2c86e5ff53425b',
 'ort-wasm-simd-threaded.wasm':'71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4'
};
export async function verified(name,bytes){
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 const hex=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 if(hex!==digests[name])throw Error('Bad model asset: '+name);
 return bytes;
}

export async function createEncoder(read,dir){
 const [weights,vocab,config,wasm]=await Promise.all(Object.keys(digests).map(async name=>verified(name,await read(name))));
 // Vite workers need an explicit location for the ORT module loader.
 if(dir)ort.env.wasm.wasmPaths={mjs:new URL('ort-wasm-simd-threaded.mjs',dir).href};
 ort.env.wasm.numThreads=1;
 ort.env.wasm.wasmBinary=wasm;
 const json=raw=>JSON.parse(new TextDecoder().decode(raw));
 const tokenizer=new Tokenizer(json(vocab),json(config));
 const session=await ort.InferenceSession.create(weights,{executionProviders:['wasm']});
 return async text=>{
  const ids=tokenizer.encode(text).ids;
  if(ids.length>96)ids.splice(95,ids.length-96); // retain the end token
  const tensor=values=>new ort.Tensor('int64',BigInt64Array.from(values,BigInt),[1,ids.length]);
  const {last_hidden_state:output}=await session.run({
   input_ids:tensor(ids),attention_mask:tensor(ids.map(()=>1)),token_type_ids:tensor(ids.map(()=>0))
  });
  // Single sequence, no padding. Mean pooling followed by L2 normalization.
  const vec=new Float32Array(384);
  if(output.data.length!==vec.length*ids.length)throw Error('Unexpected embedding dimension');
  for(let j=0;j<output.data.length;j++)vec[j%vec.length]+=output.data[j];
  const norm=Math.hypot(...vec);
  if(!Number.isFinite(norm)||!norm)throw Error('Invalid sentence vector');
  return vec.map(x=>x/norm);
 };
}

const cosine=q=>p=>q.reduce((s,x,i)=>s+x*p[i],0);
export async function scoreTasks(tasks,encode,progress=()=>{},scorer=cosine){
 const cache=new Map(),scores=[];
 const embed=async text=>{
  if(!cache.has(text))cache.set(text,await encode(text));
  return cache.get(text);
 };
 const total=new Set(tasks.flatMap(t=>[t.query,...t.passages])).size;
 for(const task of tasks){
  const score=scorer(await embed(task.query)),row=[];
  for(const text of task.passages){
   const p=await embed(text);
   row.push(score(p));
  }
  scores.push(row);
  progress(cache.size,total);
 }
 return scores;
}
