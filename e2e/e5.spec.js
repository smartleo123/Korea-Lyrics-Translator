import {test,expect} from '@playwright/test';
// Avoid retaining a second copy of the model in diagnostic traces.
test.use({trace:'off'});

async function basic(page){
 await page.addInitScript(()=>Object.defineProperty(window,'Translator',{value:undefined,configurable:true}));
 await page.goto('/');
 await page.locator('.optional-translation summary').click();
 await page.locator('#localTranslation').check();
 await page.locator('#source').fill('어느새 십 년이 흘렀어\n\n빈 병 속에 편지를 넣어');
 await page.locator('#annotate').click();
 await expect(page.locator('#e5Run')).toBeVisible({timeout:45000});
 await expect(page.locator('#output')).toContainText('흘렀어(流逝)');
}

test('E5 downloads only on demand, runs locally and preserves edits when toggled',async({page})=>{
 test.setTimeout(120000);
 const requests=[];
 page.on('request',r=>{if(r.url().includes('/e5/'))requests.push(r.url());});
 await basic(page);
 expect(requests).toHaveLength(0);
 const original=page.locator('#output [data-hanja="甁"]').filter({hasText:'병(瓶子)〔甁〕'});
 await expect(original).toBeVisible();
 const start=Date.now(),button=page.locator('#e5Run');
 await button.click();
 const time=page.locator('#output [data-translation-source="KRDICT-predicate"]').filter({hasText:'흘렀어'});
 await expect(button).toHaveText('還原一般選義',{timeout:65000});
 console.log('E5 local first pass ms',Date.now()-start);
 await expect(time).toContainText('流逝');
 const bottle=page.locator('#output [data-translation-source="KRDICT-e5"]').filter({hasText:'병(瓶子)'});
 await expect(bottle).toBeVisible();
 expect(requests).toHaveLength(5);
 expect(requests.every(url=>url.startsWith('http://127.0.0.1:4173/e5/')&&!url.includes('?'))).toBe(true);
 await button.click();
 await expect(page.locator('#output')).toContainText('흘렀어(流逝)');
 await expect(bottle).toHaveCount(0);
 await expect(original).toBeVisible();
 await button.click();
 await expect(bottle).toBeVisible();
 expect(requests).toHaveLength(5);
 await bottle.click();
 await expect(page.locator('#wordDetails')).toContainText('E5 韓文整句');
 await page.locator('#editGloss').fill('玻璃瓶');
 await page.locator('#saveEdit').click();
 await expect(page.locator('#output')).toContainText('병(玻璃瓶)');
 if(await button.isVisible()){
  await button.click();
  await expect(page.locator('#output')).toContainText('병(玻璃瓶)');
 }
});
test('failed model, cancellation and new input leave no stale E5 results',async({page})=>{
 test.setTimeout(90000);
 await page.route('**/e5/**',route=>route.fulfill({status:503,body:'offline'}));
 await basic(page);
 const button=page.locator('#e5Run');
 await button.click();
 await expect(page.locator('#e5Status')).toContainText('失敗',{timeout:15000});
 await expect(page.locator('#output')).toContainText('흘렀어(流逝)');
 await page.unroute('**/e5/**');
 let release;
 const gate=new Promise(resolve=>{release=resolve;});
 await page.route('**/e5/**',async route=>{await gate;await route.abort();});
 await button.click();
 await expect(button).toHaveText('取消 E5 分析');
 await button.click();
 await expect(page.locator('#e5Status')).toContainText('已取消');
 await expect(page.locator('#output')).toContainText('흘렀어(流逝)');
 await button.click();
 await page.locator('#source').fill('사랑의 노래');
 release();
 await expect(button).toBeHidden();
 await expect(page.locator('#output')).toBeEmpty();
});
