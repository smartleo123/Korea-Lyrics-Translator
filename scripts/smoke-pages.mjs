import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=new URL(process.env.SITE_URL.replace(/\/?$/,'/'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(90000);
 await page.goto(base.href);
 await page.waitForFunction(()=>document.querySelector('#annotate')?.disabled===false);
 const revision=await page.request.get(new URL('revision.txt?sha='+process.env.GITHUB_SHA,base).href);
 assert.equal((await revision.text()).trim(),process.env.GITHUB_SHA);
 await page.locator('#source').fill('다람쥐');
 await page.locator('summary').filter({hasText:'翻譯隱私'}).click();
 await page.locator('#localTranslation').check();
 await page.locator('#providedChinese').fill('松鼠');
 await page.locator('#annotate').click();
 await page.waitForFunction(()=>document.querySelector('#output')?.innerText.includes('松鼠'),{},{timeout:90000});
 console.log('Verified revision, analyzer, and dictionary on '+base.href);
}finally{await browser.close();}
