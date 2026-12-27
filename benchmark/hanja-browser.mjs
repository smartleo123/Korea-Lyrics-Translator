import {chromium} from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const hashes={
 transfer:'ed530e5cdaa767cb6133deae7c94f1c16a162d6d552c2a1d850626544b6e9abc',
 reserve:'a7db6ea17a853284c71561246847bd691f0877166b932e127b2151bce74e983d',
 challenge:'f8ef2f967f3f90a897eb7cfd843687f72f64447fcfe3952d62616147ef70c1ab',
 roots:'803d568cf261b836f6ef9277106e2a1b6955abade1d78f23a504480735514878'
};
const panel=(process.argv[2]||'--transfer').replace(/^--/,'');
assert.ok(Object.hasOwn(hashes,panel));
const raw=fs.readFileSync('benchmark/results/hanja-'+panel+'.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),hashes[panel]);
const cases=JSON.parse(raw).slice(0,['challenge','roots'].includes(panel)?750:1500);
const summary={};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
 for(const [version,port] of [['before',4189],['after',4188]]){
 const p=await browser.newPage();
 p.setDefaultTimeout(90000);
 const base='http://127.0.0.1:'+port;
 const errors=[];
 const origins=[];
 p.on('response',r=>{if(/origins-v[0-9]+\.json$/.test(r.url())&&r.ok())origins.push(r.url())});
 p.on('pageerror',err=>errors.push(String(err)));
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.addInitScript(()=>Object.defineProperty(window,'Translator',{value:undefined,configurable:true}));
 await p.goto(base);
 await p.locator('.optional-translation summary').click();
 await p.locator('#localTranslation').check();
 await p.locator('#annotate:enabled').waitFor({timeout:50000});
 const results=[];
 for(let i=0;i<cases.length;i+=50){
  const batch=cases.slice(i,i+50);
  await p.locator('#source').fill(batch.map(c=>c.source).join('\n\n'));
  await p.locator('#annotate').click();
  await p.locator('#loading').waitFor({state:'hidden',timeout:120000});
  const lines=await p.locator('#output .lyric-line').evaluateAll(nodes=>nodes.map(line=>[...line.childNodes].map(el=>{
    if(el.nodeType===3)return {text:el.textContent,spelling:''};
    const c=el.cloneNode(true);
    c.querySelectorAll('.gloss').forEach(x=>x.remove());
    const printed=el.querySelector('.origin')?.textContent.slice(1,-1)||el.querySelector('.gloss')?.textContent.slice(1,-1).split(' · ')[0]||'';
    return {text:c.textContent,spelling:el.dataset.kind==='hanja'?printed:''};
  })));
  assert.equal(lines.length,batch.length*2-1);
  for(const [j,c] of batch.entries()){
   const parts=lines[j*2];assert.equal(parts.map(p=>p.text).join(''),c.source);
   let claim='',offset=0,exact=true;
   for(const p of parts){
    const start=offset;offset+=[...p.text].length;
    if(offset<=c.start||start>=c.start+c.word.length||!p.spelling)continue;
    if(start!==c.start+claim.length)exact=false;
    claim+=p.spelling;
   }
   results.push({id:c.id,claim,gold:c.gold,hit:!!claim&&exact&&claim.normalize('NFC')===c.gold});
  }
  console.log(version,results.length);
 }
 assert.deepEqual(errors,[]);
 if(['challenge','roots'].includes(panel)){
  const revision=version==='before'?2:3;
  assert.ok(origins.some(url=>url.endsWith('origins-v'+revision+'.json')));
 }
 const count=f=>results.filter(f).length;
 const hits=count(r=>r.hit),claims=count(r=>r.claim),gold=count(r=>r.gold);
 summary[version]={count:results.length,gold,hits,claims,falsePositive:count(r=>r.claim&&!r.gold),
  precision:hits/claims,recall:hits/gold,f1:2*hits/(gold+claims)};
 await p.close();
 }
 console.log(JSON.stringify(summary,null,2));
 fs.writeFileSync('benchmark/results/hanja-'+panel+'-browser.json',JSON.stringify(summary,null,2)+'\n');
}finally{await browser.close()}
