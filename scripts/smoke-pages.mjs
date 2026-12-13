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
 await page.addInitScript(()=>Object.defineProperty(window,'Translator',{value:undefined,configurable:true}));
 await page.goto(base.href);
 await page.waitForFunction(()=>document.querySelector('#annotate')?.disabled===false);
 await page.locator('#source').fill('다람쥐');
 await page.locator('summary').filter({hasText:'翻譯隱私'}).click();
 await page.locator('#localTranslation').check();
 await page.locator('#providedChinese').fill('松鼠');
 await page.locator('#annotate').click();
 await page.waitForFunction(()=>document.querySelector('#output')?.innerText.includes('松鼠'),{},{timeout:90000});
 await page.locator('#providedChinese').fill('');
 await page.locator('#source').fill('무대에 선 가수\n사람들의 인기를 얻고\n그대는 나의 별\n위대한 업적을 남겼어\n\n밤하늘의 달\n저 멀리\n그대는 나의 별\n망원경으로 바라봐');
 await page.locator('#annotate').click();
 await page.locator('#output [data-translation-source="KRDICT-figurative"]').filter({hasText:'巨星'}).waitFor();
 await page.locator('#output .word').filter({hasText:'별(星星)'}).waitFor();
 await page.locator('#source').fill('사랑의 노래\n\n모자를 쓰고');
 await page.locator('#annotate').click();
 await page.locator('#output [data-translation-source="KRDICT-grade"]').filter({hasText:'사랑(愛)'}).waitFor();
 await page.locator('#output [data-translation-source="KRDICT-object"]').filter({hasText:'쓰고(戴)'}).waitFor();
 await page.locator('#source').fill('선수와 감독');
 await page.locator('#annotate').click();
 await page.locator('#output [data-translation-source="KRDICT-vector"]').filter({hasText:'教練'}).waitFor();
 await page.locator('#source').fill('기상 예보');
 await page.locator('#providedChinese').fill('天氣預報');
 await page.locator('#annotate').click();
 await page.locator('#output [data-translation-source="KRDICT-synonym"]').filter({hasText:'氣象'}).waitFor();
 console.log('Verified revision, analyzer, dictionary, stanza, homograph, object, vector and synonym readings on '+base.href);
}finally{await browser.close();}
