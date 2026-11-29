import {createHash} from 'node:crypto';
export const normalized=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export const digest=s=>createHash('sha256').update(s).digest('hex');
// All previously exposed artists belong to development. New artist groups
// are assigned deterministically; related solo/group acts share a family.
const families=[['BoA'],['TVXQ!'],['NCT 127','NCT DREAM'],['BTS'],['Girls’ Generation',"Girls' Generation",'TAEYEON'],['BIGBANG'],['2NE1'],['Highlight'],['Wonder Girls','선미'],['Fin.K.L','이효리']];
const family=artist=>normalized(families.find(g=>g.some(a=>normalized(a)===normalized(artist)))?.[0]||artist);
export function partition(catalog){
 const exposed=new Set(catalog.filter(s=>Number(s.id.split('-').at(-1))<=100).map(s=>family(s.artist)));
 return catalog.map(s=>{
  const group=family(s.artist);
  const bucket=parseInt(digest('artist-split-v1:'+group).slice(0,8),16)%100;
  return {...s,group,split:exposed.has(group)||bucket<60?'development':bucket<80?'validation':'test'};
 });
}
export function selectSongs(catalog,{split='development',offset=0,limit=20}={}){
 // Round-robin artist groups, so a small batch does not contain one artist.
 const groups=new Map();
 for(const s of partition(catalog).filter(s=>s.split===split)){
  if(!groups.has(s.group))groups.set(s.group,[]);
  groups.get(s.group).push(s);
 }
 const queues=[...groups.values()].sort((a,b)=>digest(a[0].group).localeCompare(digest(b[0].group)));
 const out=[];while(queues.some(q=>q.length))for(const q of queues)if(q.length)out.push(q.shift());
 return out.slice(offset,offset+limit);
}
