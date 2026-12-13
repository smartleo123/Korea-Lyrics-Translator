// The dense model sees Korean definitions only. Keep labels and examples
// out of the training stream, including examples masked by evaluations.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {getDictionaryConverter,DICTIONARY_REVISION as revision} from '../src/krdict.js';
import {topicTerms} from '../src/topic-terms.js';
import {contextSenses} from '../src/context-ranker.js';

const base='public/krdict/'+revision+'/';
const read=name=>JSON.parse(readFileSync(base+'shards/'+name,'utf8'));
const convert=await getDictionaryConverter();
const nouns=new Set(),docs=[],edges=new Map(),needed=new Map();
const han=/^[㐀-鿿]{1,8}$/u;
for(const file of readdirSync(base+'shards/core').sort()){
 const core=read('core/'+file),zh=read('tr/zh/'+file);
 for(const [head,entries] of Object.entries(core)){
  if(!/^[가-힣]+$/u.test(head))continue;
  for(const entry of entries){
   if(entry.p==='명사')nouns.add(head);
   for(const {d} of entry.s)if(d)docs.push([head,d]);
  }
  const senses=contextSenses(entries,zh[head],convert);
  for(const {pos,labels,definition} of senses){
   if(!['명사','동사','형용사'].includes(pos))continue;
   const words=[...new Set(labels.filter(l=>han.test(l)))];
   if(senses.filter(s=>s.pos===pos).length>1){
    for(const label of words){
     const key=pos+label;
     if(!needed.has(key))needed.set(key,new Set());
     needed.get(key).add(head);
    }
   }
   if(definition?.includes('(비유적으로)'))continue;
   for(const label of words)for(const alias of words){
    if(alias.length<2||label===alias||alias.includes(label)||label.includes(alias))continue;
    const key=[pos,label,alias].join('/');
    if(!edges.has(key))edges.set(key,new Set());
    edges.get(key).add(head);
   }
  }
 }
}
// One origin is sufficient to exclude self-evidence. For a single Han
// character require two independent witnesses after excluding the target.
const pairs=[];
for(const [key,origins] of edges){
 const [pos,label,alias]=key.split('/');
 const min=label.length===1?2:1;
 const targets=needed.get(pos+label);
 if(!targets||origins.size<min)continue;
 const exclude=origins.size>min?[]:[...origins].filter(head=>targets.has(head));
 if(exclude.length<targets.size)pairs.push([pos,label,alias,exclude]);
}
writeFileSync(base+'aliases-v1.json',JSON.stringify({revision,pairs}));
const documents=docs.map(([head,text])=>{
 const words=topicTerms(text,w=>nouns.has(w));
 if(nouns.has(head))words.add(head);
 return [...words].sort();
});
console.log(pairs.length,'directed alias pairs,',docs.length,'definitions');
const result=spawnSync('python3',['scripts/train-vectors.py',revision,base+'vectors-v1.json'],{
 input:JSON.stringify(documents),stdio:['pipe','inherit','inherit'],
 env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}
});
if(result.error)throw result.error;
if(result.status!==0)throw Error('Vector training failed');
