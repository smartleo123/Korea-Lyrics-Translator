// Validate imported and previously stored entries before they reach the renderer.
const WORD=/^(?:[가-힣]+|[A-Za-z][A-Za-z0-9'_’\-]*)$/u;
const TYPES=new Set(['native','hanja','loan','unknown']);
export function parseGlossary(raw){
 const data=JSON.parse(raw);
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('詞表格式錯誤');
 const clean=Object.create(null);
 for(const [word,entry] of Object.entries(data)){
  if(!WORD.test(word)||Object.hasOwn(Object.prototype,word)||!entry||!TYPES.has(entry.type)||typeof entry.gloss!=='string')
   throw Error('詞表含有無效詞條');
  clean[word]={type:entry.type,gloss:entry.gloss,source:'custom'};
 }
 return clean;
}
export function bindGlossaryControls({entries,replace,download,clearCache,message}){
 const id=name=>document.getElementById(name);
 id('saveGlossary').onclick=()=>download('韓文自訂詞表.json',JSON.stringify(entries(),null,2),'application/json');
 id('loadGlossary').onchange=async event=>{
  const input=event.target,file=input.files[0];
  if(!file)return;
  try{
   if(file.size>2*1024*1024)throw Error('詞表檔案超過 2 MB');
   const next=parseGlossary(await file.text());
   replace({...entries(),...next});
   message('已匯入 '+Object.keys(next).length+' 筆自訂詞義。');
  }catch(error){message('匯入失敗：'+error.message);}
  finally{input.value='';}
 };
 id('clearGlossary').onclick=()=>{
  if(confirm('清除所有已儲存的自訂詞義？')){
   try{replace({});message('已清除自訂詞義。');}catch{message('無法清除瀏覽器自訂詞義。');}
  }
 };
 id('clearMtCache').onclick=()=>{
  if(confirm('清除這個瀏覽器儲存的逐行與單詞翻譯？')){
   try{clearCache();message('已清除翻譯快取。');}catch{message('無法清除瀏覽器快取。');}
  }
 };
}
