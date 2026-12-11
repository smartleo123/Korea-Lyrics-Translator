import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.SITE_URL.replace(/\/?$/,'/'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(90000);
 const revisionUrl=new URL('revision.txt',base);
 let revision='';
 for(let attempt=0;attempt<12;attempt++){
  revisionUrl.searchParams.set('check',process.env.GITHUB_SHA+'-'+attempt);
  const response=await page.request.get(revisionUrl.href,{timeout:10000});
  if(response.ok())revision=(await response.text()).trim();
  if(revision===process.env.GITHUB_SHA)break;
  await new Promise(resolve=>setTimeout(resolve,5000));
 }
 assert.equal(revision,process.env.GITHUB_SHA);
 await page.goto(base.href);
 await page.waitForFunction(()=>document.querySelector('#annotate')?.disabled===false);
 await page.locator('#source').fill('다람쥐');
 await page.locator('summary').filter({hasText:'翻譯隱私'}).click();
 await page.locator('#localTranslation').check();
 await page.locator('#providedChinese').fill('松鼠');
 await page.locator('#annotate').click();
 await page.waitForFunction(()=>document.querySelector('#output')?.innerText.includes('松鼠'),{},{timeout:90000});
 console.log('Verified revision, analyzer, and dictionary on '+base.href);
}finally{await browser.close();}
