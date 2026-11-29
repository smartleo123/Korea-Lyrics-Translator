import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {Garu} from 'garu-ko';
import {MODEL_FILES,normalizeKiwiTokens} from '../src/kiwi-adapter.js';
export async function loadBenchmarkAnalyzer(){
 const garu=await Garu.load();
 try{
  const quality=JSON.parse(readFileSync('public/kiwi-quality.json','utf8'));
  if(!quality.enabled)throw Error('Kiwi not enabled');
  const {KiwiBuilder}=await import('kiwi-nlp');
  const builder=await KiwiBuilder.create(resolve('node_modules/kiwi-nlp/dist/kiwi-wasm.wasm'));
  const kiwi=await builder.build({modelType:'cong',modelFiles:Object.fromEntries(MODEL_FILES.map(name=>[name,readFileSync('public/kiwi-model/'+name)]))});
  return {name:'Kiwi',analyze:s=>normalizeKiwiTokens(s,kiwi.tokenize(s))};
 }catch(e){console.warn('Benchmark using Garu:',String(e));return {name:'Garu',analyze:s=>garu.analyze(s).tokens};}
}
