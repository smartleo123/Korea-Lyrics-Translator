import {readFile} from 'node:fs/promises';
import {DICTIONARY_BASE,DICTIONARY_REVISION} from '../src/krdict.js';

// Read the same packaged shards that Pages serves. Unknown initial syllables
// legitimately have no dictionary entry.
export async function releasedShard(url){
 const root=DICTIONARY_BASE.split('/shards/')[0]+'/shards/';
 if(!url.startsWith(root))throw Error('Unexpected dictionary origin');
 const path=url.slice(root.length);
 if(!/^(core|tr\/zh)\/[0-9a-f]+\.json$/.test(path))throw Error('Unexpected shard path');
 try{
  const data=JSON.parse(await readFile('public/krdict/'+DICTIONARY_REVISION+'/shards/'+path,'utf8'));
  return {ok:true,json:async()=>data};
 }catch(error){
  if(error.code!=='ENOENT')throw error;
  return {ok:true,json:async()=>({})};
 }
}
