// Package immutable, verified weights for offline inference on GitHub Pages.
import {execFileSync} from 'node:child_process';
import {copyFileSync,mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {digests,modelDirectory,verified} from '../src/e5-encoder.js';
const revision='761b726dd34fb83930e26aab4e9ac3899aa1fa78';
const url='https://huggingface.co/Xenova/multilingual-e5-small/resolve/'+revision+'/';
const dir='public/'+modelDirectory;
mkdirSync(dir,{recursive:true});
for(const file of Object.keys(digests)){
 const dest=dir+file;
 if(existsSync(dest)){
  try{await verified(file,readFileSync(dest));continue;}catch{/* Replace corrupt assets below. */}
 }
 const bytes=file.endsWith('.wasm')?readFileSync('node_modules/onnxruntime-web/dist/'+file):
  execFileSync('curl',['-fsSL','--retry','3','--max-time','240',url+(file.endsWith('.onnx')?'onnx/':'')+file],{maxBuffer:130000000});
 await verified(file,bytes);
 writeFileSync(dest,bytes);
}
console.log('Verified multilingual-E5-small',revision);
copyFileSync('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs',dir+'ort-wasm-simd-threaded.mjs');
const notices=[
 'Multilingual E5 small • https://huggingface.co/intfloat/multilingual-e5-small',
 'ONNX conversion • https://huggingface.co/Xenova/multilingual-e5-small/tree/'+revision,
 'ONNX Runtime Web • https://github.com/microsoft/onnxruntime',
 readFileSync('scripts/licenses/e5-mit.txt','utf8'),
 'Hugging Face Tokenizers • https://github.com/huggingface/tokenizers.js',
 readFileSync('node_modules/@huggingface/tokenizers/LICENSE','utf8')
];
writeFileSync(dir+'NOTICE.txt',notices.join('\n\n'));
