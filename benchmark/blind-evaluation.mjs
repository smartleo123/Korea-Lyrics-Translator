// Offline evaluation: predictions must be frozen before reading the gold file.
// IDs refer to one occurrence, not every instance of a headword in a song.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const canonical=value=>String(value??'').normalize('NFKC').trim().toLowerCase();
function indexed(rows){
 const result=new Map();
 for(const row of rows){
  if(typeof row.id!=='string'||!row.id.trim()||result.has(row.id))throw Error('Invalid or duplicate occurrence ID');
  result.set(row.id,row);
 }
 return result;
}
export function gradeBlindPanel(gold,predictions,development){
 if(!gold.length||!development.length)throw Error('Missing gold panel or development exposure inventory');
 const answers=indexed(gold),predicted=indexed(predictions);
 const axes=['artistGroup','songId','lemma'];
 const exposed=new Map(axes.map(key=>[key,new Set()]));
 for(const row of development)for(const key of axes){
  const value=canonical(row[key]);
  if(!value)throw Error('Incomplete exposure inventory: '+key);
  exposed.get(key).add(value);
 }
 for(const id of predicted.keys())if(!answers.has(id))throw Error('Unknown prediction ID: '+id);
 const misses=[];
 let answered=0;
 for(const row of gold){
  for(const key of axes){
   const value=canonical(row[key]);
   if(!value||exposed.get(key).has(value))throw Error('Missing or exposed '+key+' in '+row.id);
  }
  if(!row.source||!row.license||!row.reviewer||row.review!=='human-adjudicated'||!/^\d+-[1-9]\d*$/.test(row.senseId))
   throw Error('Incomplete review, licensing or sense ID: '+row.id);
  const prediction=predicted.get(row.id);
  if(prediction?.senseId)answered++;
  if(prediction?.senseId!==row.senseId)misses.push({id:row.id,reason:prediction?.senseId?'sense-mismatch':'abstained'});
 }
 return {total:gold.length,answered,correct:gold.length-misses.length,misses};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const files=process.argv.slice(2);
 if(files.length!==3)throw Error('Usage: node benchmark/blind-evaluation.mjs gold.json predictions.json development.json');
 const buffers=files.map(path=>readFileSync(path));
 const data=buffers.map(buffer=>JSON.parse(buffer));
 console.log(JSON.stringify({...gradeBlindPanel(...data),sha256:buffers.map(buffer=>createHash('sha256').update(buffer).digest('hex'))},null,2));
}
