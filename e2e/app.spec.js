test('first translate sentence, then retain complete word glosses even without literal overlap',async({page})=>{
 const queryHistory=[];
 await page.route('https://api.mymemory.translated.net/**',route=>{
  const q=new URL(route.request().url()).searchParams.get('q')||'';
  queryHistory.push(q);
  const text=q.includes('머니까')&&q.includes('당장')?'我現在就想走，但是有點遠。':
   q==='머니까'?'遠':'想走';
  return route.fulfill({json:{responseStatus:200,responseData:{translatedText:text}}});
 });
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#source').fill('당장 가고 싶지만 좀 머니까');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 const plain=await page.locator('#output').innerText();
 expect(plain).toContain('당장');
 expect(plain).toContain('머니까');
 expect(plain).toContain('遠');
 expect(queryHistory[0]).toBe('당장 가고 싶지만 좀 머니까');
 await page.locator('#toggleChinese').click();
 await expect(page.locator('.line-translation')).toContainText('我現在就想走');
});
test('minimal lyrics placeholder, removed dictionary buttons, and downloadable PDF',async({page})=>{
 await page.route('https://api.mymemory.translated.net/**',route=>
  route.fulfill({json:{responseStatus:200,responseData:{translatedText:'愛你'}}}));
 await page.goto('/');
 await expect(page.locator('#source')).toHaveAttribute('placeholder','把韓文歌詞貼在這裡');
 await expect(page.locator('#exportDict')).toHaveCount(0);
 await expect(page.locator('#importDict')).toHaveCount(0);
 await expect(page.locator('#downloadPdf')).toBeDisabled();
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#title').fill('測試歌曲');
 await page.locator('#source').fill('사랑해\\n\\n안녕');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await expect(page.locator('#downloadPdf')).toBeEnabled();
 const downloadPromise=page.waitForEvent('download',{timeout:45000});
 await page.locator('#downloadPdf').click();
 const file=await downloadPromise;
 expect(file.suggestedFilename()).toBe('測試歌曲-詞源對照.pdf');
 const fs=await import('node:fs/promises');
 const pdf=await fs.readFile(await file.path());
 expect(pdf.subarray(0,5).toString('ascii')).toBe('%PDF-');
 expect(pdf.length).toBeGreaterThan(1000);
});

import {test,expect} from '@playwright/test';

test('long annotated lines never squeeze the left search panel',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.route('https://api.mymemory.translated.net/**',route=>
  route.fulfill({json:{responseStatus:200,responseData:{translatedText:'完整的中文翻譯'}}}));
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 const before=await page.locator('.layout > .panel').first().boundingBox();
 expect(before.width).toBeGreaterThan(400);
 await page.locator('#title').fill('Magnetic');
 await page.locator('#artist').fill('ILLIT');
 const long='내 심장이 '+('너무너무길게이어지는한국어가사'.repeat(18));
 await page.locator('#source').fill(long);
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 const left=await page.locator('.layout > .panel').first().boundingBox();
 const right=await page.locator('.layout > .panel').nth(1).boundingBox();
 expect(left.width).toBeGreaterThan(400);
 expect(Math.abs(before.width-left.width)).toBeLessThan(3);
 expect(right.x).toBeGreaterThanOrEqual(left.x+left.width);
 expect(right.x+right.width).toBeLessThanOrEqual(1440);
 const overflow=await page.locator('#output').evaluate(el=>el.scrollWidth>el.clientWidth);
 expect(overflow).toBe(true);
 await expect(page.locator('#findLyrics')).toBeVisible();
});
test('showing translated long lyric lines does not shrink the input panel',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.route('https://api.mymemory.translated.net/**',route=>
  route.fulfill({json:{responseStatus:200,responseData:{translatedText:'這是一段很長的中文翻譯'.repeat(30)}}}));
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 const original=await page.locator('.layout > .panel').first().boundingBox();
 await page.locator('#source').fill('내 심장이 계속 뛰어');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await page.locator('#toggleChinese').click();
 await expect(page.locator('.line-translation')).toBeVisible();
 const after=await page.locator('.layout > .panel').first().boundingBox();
 expect(after.width).toBeGreaterThanOrEqual(410);
 expect(Math.abs(original.width-after.width)).toBeLessThan(2);
 expect(await page.locator('#output').evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
});

test('medium viewport uses one column instead of squeezing inputs',async({page})=>{
 await page.setViewportSize({width:900,height:800});
 await page.goto('/');
 const input=await page.locator('.layout > .panel').first().boundingBox();
 const result=await page.locator('.layout > .panel').nth(1).boundingBox();
 expect(result.y).toBeGreaterThanOrEqual(input.y+input.height);
 expect(input.width).toBeGreaterThan(600);
});

test('search panel and annotations stack cleanly on small screens',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 const panels=page.locator('.layout > .panel');
 const a=await panels.first().boundingBox();
 const b=await panels.nth(1).boundingBox();
 expect(b.y).toBeGreaterThan(a.y+a.height);
 expect(a.x+a.width).toBeLessThanOrEqual(390);
 expect(b.x+b.width).toBeLessThanOrEqual(390);
});


test('Hanja spelling is preserved while contextual meaning stays in the sentence translation',async({page})=>{
 const queries=[];
 await page.route('https://api.mymemory.translated.net/**',route=>{
  const q=new URL(route.request().url()).searchParams.get('q')||'';
  queries.push(q);
  const translation=q==='당장 가고'?'現在想走':q==='가고'?'想走':q==='당장'?'現在':'不確定';
  return route.fulfill({json:{responseStatus:200,responseData:{translatedText:translation}}});
 });
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#source').fill('당장 가고');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 const result=await page.locator('#output').innerText();
 expect(queries[0]).toBe('당장 가고');
 expect(result).toContain('당장(當場)');
 expect(result).not.toContain('當場 ·');
 expect(result).toContain('가고(走)');
 expect(result).not.toContain('暈厥');
 await page.locator('#toggleChinese').click();
 await expect(page.locator('.line-translation')).toContainText('現在想走');
});

test('sentence translation happens before word annotation and toggle reuses it',async({page})=>{
 const requests=[];
 await page.route('https://api.mymemory.translated.net/**',route=>{
  const query=new URL(route.request().url()).searchParams.get('q')||'';
  requests.push(query);
  const reply=query.includes('맘이')?'我的心很痛':'心';
  route.fulfill({json:{responseStatus:200,responseData:{translatedText:reply}}});
 });
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#source').fill('내 맘이 아파와');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 expect(requests[0]).toBe('내 맘이 아파와');
 await expect(page.locator('#output')).toContainText('맘이');
 await expect(page.locator('#output .line-translation')).toHaveCount(0);
 const before=requests.length;
 await page.locator('#toggleChinese').click();
 await expect(page.locator('#output .line-translation')).toHaveCount(1);
 expect(requests.length).toBe(before);
 await page.locator('#toggleChinese').click();
 await expect(page.locator('#output .line-translation')).toHaveCount(0);
 expect(requests.length).toBe(before);
});
test('a provided Chinese sentence guides annotation before word-only translation',async({page})=>{
 const requests=[];
 await page.route('https://api.mymemory.translated.net/**',route=>{
  const q=new URL(route.request().url()).searchParams.get('q')||'';
  requests.push(q);
  route.fulfill({json:{responseStatus:200,responseData:{translatedText:'我的心'}}});
 });
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#source').fill('내 맘이 아파와');
 await page.locator('details.optional-translation summary').click();
 await page.locator('#providedChinese').fill('我的心感到疼痛');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 expect(requests).not.toContain('내 맘이 아파와');
 await expect(page.locator('#output')).toContainText('맘이');
 await page.locator('#toggleChinese').click();
 await expect(page.locator('.line-translation')).toContainText('我的心感到疼痛');
});

test('fullscreen reading mode enlarges annotated lyrics, remembers font size and exits',async({page})=>{
 await page.route('https://api.mymemory.translated.net/**',route=>route.fulfill({json:{
  responseStatus:200,responseData:{translatedText:'我愛你'}
 }}));
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await expect(page.locator('#openReader')).toBeDisabled();
 await page.locator('#title').fill('閱讀測試');
 await page.locator('#source').fill('사랑해\n\n안녕');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await expect(page.locator('#openReader')).toBeEnabled();
 await page.locator('#openReader').click();
 await expect(page.locator('#readerDialog')).toBeVisible();
 await expect(page.locator('#readerTitle')).toHaveText('閱讀測試');
 await expect(page.locator('#readerLyrics .lyric-entry')).toHaveCount(3);
 await expect(page.locator('#readerLyrics')).toContainText('사랑');
 await expect(page.locator('#readerFontSize')).toHaveText('30px');
 await page.getByRole('button',{name:'放大歌詞字體'}).click();
 await expect(page.locator('#readerFontSize')).toHaveText('34px');
 await expect(page.locator('#readerLyrics')).toHaveCSS('font-size','34px');
 await page.getByRole('button',{name:'縮小歌詞字體'}).click();
 await expect(page.locator('#readerFontSize')).toHaveText('30px');
 await page.keyboard.press('Escape');
 await expect(page.locator('#readerDialog')).not.toBeVisible();
 await page.locator('#openReader').click();
 await expect(page.locator('#readerDialog')).toBeVisible();
 await page.locator('#closeReader').click();
 await expect(page.locator('#readerDialog')).not.toBeVisible();
 await page.locator('#source').fill('새로 바꾼 가사');
 await expect(page.locator('#openReader')).toBeDisabled();
});
test('fullscreen reading dialog fits mobile and renders enabled Chinese translation',async({page})=>{
 await page.setViewportSize({width:375,height:667});
 await page.route('https://api.mymemory.translated.net/**',route=>route.fulfill({json:{
  responseStatus:200,responseData:{translatedText:'我愛你'}
 }}));
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#source').fill('사랑해');
 await page.locator('#toggleChinese').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await page.locator('#openReader').click();
 await expect(page.locator('#readerDialog')).toBeVisible();
 await expect(page.locator('#readerLyrics .line-translation')).toHaveCount(1);
 const bounds=await page.locator('#readerDialog').boundingBox();
 expect(bounds.x).toBeGreaterThanOrEqual(0);
 expect(bounds.x+bounds.width).toBeLessThanOrEqual(376);
 await page.locator('#closeReader').click();
 await expect(page.locator('#readerDialog')).not.toBeVisible();
});

test('usage help opens from upper-right, consolidates text, and closes by button or Escape',async({page})=>{
 await page.goto('/');
 await expect(page.locator('#helpOpen')).toBeVisible();
 await expect(page.locator('#helpDialog')).not.toBeVisible();
 await expect(page.locator('header p')).toHaveCount(0);
 await expect(page.locator('.callout')).toHaveCount(0);
 await expect(page.locator('.foot')).toHaveCount(0);
 await page.locator('#helpOpen').click();
 await expect(page.locator('#helpDialog')).toBeVisible();
 await expect(page.locator('#helpDialog')).toContainText('紅色漢字詞');
 await expect(page.locator('#helpDialog')).toContainText('LRCLIB 搜尋');
 await expect(page.locator('#helpDialog')).toContainText('Garu 形態分析');
 await expect(page.locator('#helpDialog')).toContainText('非完美語意判斷');
 await page.getByRole('button',{name:'關閉使用說明'}).click();
 await expect(page.locator('#helpDialog')).not.toBeVisible();
 await page.locator('#helpOpen').click();
 await page.keyboard.press('Escape');
 await expect(page.locator('#helpDialog')).not.toBeVisible();
 await page.locator('#source').fill('사랑해');
 await expect(page.locator('#source')).toHaveValue('사랑해');
});
test('usage help remains usable on narrow mobile screens',async({page})=>{
 await page.setViewportSize({width:375,height:667});
 await page.goto('/');
 await expect(page.locator('#helpOpen')).toBeInViewport();
 await page.locator('#helpOpen').click();
 await expect(page.locator('#helpDialog')).toBeVisible();
 const bounds=await page.locator('#helpDialog').boundingBox();
 expect(bounds.x).toBeGreaterThanOrEqual(0);
 expect(bounds.x+bounds.width).toBeLessThanOrEqual(375);
 await page.getByRole('button',{name:'關閉使用說明'}).click();
 await expect(page.locator('#helpDialog')).not.toBeVisible();
});


test.beforeEach(async({page})=>{
 page.on('pageerror',err=>console.log('BROWSER PAGE ERROR:',err.stack||err.message));
 page.on('console',msg=>{if(msg.type()==='error')console.log('BROWSER CONSOLE ERROR:',msg.text());});
});

test('output heading follows song changes immediately, even during translation',async({page})=>{
 await page.route('https://api.mymemory.translated.net/**',async route=>{
  await new Promise(resolve=>setTimeout(resolve,350));
  try{await route.fulfill({json:{responseStatus:200,responseData:{translatedText:'翻譯'}}});}catch{}
 });
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#title').fill("It's Me");
 await expect(page.locator('#outputTitle')).toHaveText("02　It's Me");
 await page.locator('#source').fill('처음보는낯선문장과 가사가 계속이어져');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeVisible();
 await page.locator('#title').fill('Catch the Stars');
 await expect(page.locator('#outputTitle')).toHaveText('02　Catch the Stars');
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await expect(page.locator('#outputTitle')).toHaveText('02　Catch the Stars');
 await page.locator('#source').fill('새로운 노래의 가사');
 await expect(page.locator('#outputTitle')).toHaveText('02　Catch the Stars');
 await page.locator('#clear').click();
 await expect(page.locator('#outputTitle')).toHaveText('02　歌詞標註結果');
});
test('manual lyrics preserve stanza breaks and show optional Chinese line translation',async({page})=>{
 await page.route('https://api.mymemory.translated.net/**',route=>{
  const q=new URL(route.request().url()).searchParams.get('q')||'';
  route.fulfill({json:{responseStatus:200,responseData:{translatedText:q.includes('사랑')?'我愛你':'你好'}}});
 });
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#source').fill('사랑해\n\n안녕');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 console.log('LYRIC DEBUG',await page.locator('#notice').textContent(),(await page.locator('#output').innerHTML()).slice(0,200));
 await expect(page.locator('.lyric-entry')).toHaveCount(3);
 await expect(page.locator('.lyric-entry').nth(1)).toHaveText('');
 await page.locator('#toggleChinese').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await expect(page.locator('.line-translation')).toHaveCount(2);
 await expect(page.locator('.lyric-entry').nth(1)).toHaveText('');
 await page.locator('#toggleChinese').click();
 await expect(page.locator('.line-translation')).toHaveCount(0);
});

test('LRCLIB artist search gives one compact list of song titles',async({page})=>{
 await page.route('https://lrclib.net/api/search?*',route=>route.fulfill({json:[
  {id:91,trackName:'밤편지',artistName:'IU',albumName:'Palette'},
  {id:92,trackName:'밤편지',artistName:'IU',albumName:'Live'},
  {id:93,trackName:'좋은 날',artistName:'IU',albumName:'Real'},
  {id:94,trackName:'IU Song',artistName:'Someone Else'}
 ]}));
 await page.goto('/');
 await page.locator('#artist').fill('IU');
 await page.locator('#findArtistSongs').click();
 await expect(page.locator('#songResults')).toContainText('밤편지');
 await expect(page.locator('#songResults')).toContainText('좋은 날');
 await expect(page.locator('.song-option')).toHaveCount(2);
 await expect(page.locator('.song-option select')).toHaveCount(1);
 await expect(page.locator('#songResults')).not.toContainText('Someone Else');
});

test('LRCLIB title lookup does not replace manual input with English lyrics',async({page})=>{
 await page.route('https://lrclib.net/api/search?*',route=>route.fulfill({json:[
  {id:44,trackName:'예시',artistName:'가수',albumName:'Original'}
 ]}));
 await page.route('https://lrclib.net/api/get/44',route=>route.fulfill({json:{
  id:44,trackName:'예시',artistName:'가수',
  plainLyrics:'I love you forever\nYou are my sunshine'
 }}));
 await page.goto('/');
 await page.locator('#source').fill('기존 한국어 가사');
 await page.locator('#title').fill('예시');
 await page.locator('#findLyrics').click();
 await expect(page.locator('#songResults')).toContainText('예시');
 await page.getByRole('button',{name:'帶入歌詞'}).first().click();
 await expect(page.locator('#songSearchStatus')).toContainText('讀取失敗');
 await expect(page.locator('#source')).toHaveValue('기존 한국어 가사');
});

test('song and artist inputs use precise LRCLIB metadata search',async({page})=>{
 let requested='';
 await page.route('https://lrclib.net/api/search?*',route=>{
  requested=route.request().url();
  return route.fulfill({json:[{
   id:106,trackName:"It's Me",artistName:'ILLIT',albumName:'Original'
  }]});
 });
 await page.goto('/');
 await page.locator('#title').fill('It′s Me');
 await page.locator('#artist').fill('ILLIT');
 await page.locator('#findLyrics').click();
 await expect(page.locator('#songResults')).toContainText("It's Me");
 const params=new URL(requested).searchParams;
 expect(params.get('track_name')).toBe("It's Me");
 expect(params.get('artist_name')).toBe('ILLIT');
 expect(params.has('q')).toBe(false);
});

test('editing lyrics while a selected song loads never overwrites manual work',async({page})=>{
 await page.route('https://lrclib.net/api/search?*',route=>route.fulfill({json:[
  {id:78,trackName:'테스트',artistName:'가수',albumName:'Single'}
 ]}));
 await page.route('https://lrclib.net/api/get/78',async route=>{
  await new Promise(resolve=>setTimeout(resolve,350));
  try{await route.fulfill({json:{
   id:78,trackName:'테스트',artistName:'가수',
   plainLyrics:'사랑해 너를\\n많이 보고 싶어'
  }});}catch{}
 });
 await page.goto('/');
 await page.locator('#title').fill('테스트');
 await page.locator('#findLyrics').click();
 await page.getByRole('button',{name:'帶入歌詞'}).click();
 await page.locator('#source').fill('내가 직접 입력한 가사');
 await expect(page.locator('#source')).toHaveValue('내가 직접 입력한 가사');
 await page.waitForTimeout(600);
 await expect(page.locator('#source')).toHaveValue('내가 직접 입력한 가사');
});

test('BESTie artist search retries Korean stage name when English query misses',async({page})=>{
 const searched=[];
 await page.route('https://lrclib.net/api/search?*',route=>{
  const q=new URL(route.request().url()).searchParams.get('q');
  searched.push(q);
  return route.fulfill({json:q==='베스티'?[
   {id:750,trackName:'연애의 조건',artistName:'베스티 (BESTie)',albumName:'Hot Baby'}
  ]:[]});
 });
 await page.goto('/');
 await page.locator('#artist').fill('bestie');
 await page.locator('#findArtistSongs').click();
 await expect(page.locator('#songResults')).toContainText('연애의 조건');
 expect(searched).toEqual(['bestie','베스티']);
});
test('empty lyric catalog does not imply the artist does not exist',async({page})=>{
 await page.route('https://lrclib.net/api/search?*',route=>route.fulfill({json:[]}));
 await page.goto('/');
 await page.locator('#artist').fill('bestie');
 await page.locator('#findArtistSongs').click();
 await expect(page.locator('#songSearchStatus')).toContainText('不代表歌手不存在');
});

test('unverified lyric words preserve Hangul and line structure without forced meanings',async({page})=>{
 await page.route('https://api.mymemory.translated.net/**',route=>route.fulfill({json:{
  responseStatus:200,responseData:{translatedText:'沒有可確認的對應詞義'}
 }}));
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#source').fill('꾸준한 네 좋아요\n비싼 보석함\n솔직함');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await expect(page.locator('.lyric-entry')).toHaveCount(3);
 const text=await page.locator('#output').innerText();
 expect(text).toContain('꾸준한');
 expect(text).toContain('비싼');
 expect(text).toContain('보석');
 expect(text).toContain('솔직함');
 expect(text).not.toContain('摳門鬼');
});

test('editing provided Chinese after annotation invalidates outdated results',async({page})=>{
 await page.route('https://api.mymemory.translated.net/**',route=>
  route.fulfill({json:{responseStatus:200,responseData:{translatedText:'你好'}}}));
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#source').fill('사랑해');
 await page.locator('details.optional-translation').evaluate(el=>el.open=true);
 await page.locator('#providedChinese').fill('我愛你');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await page.locator('#toggleChinese').click();
 await expect(page.locator('.line-translation')).toContainText('我愛你');
 await page.locator('#providedChinese').fill('新的人工譯文');
 await expect(page.locator('.line-translation')).toHaveCount(0);
 await expect(page.locator('#download')).toBeDisabled();
 await expect(page.locator('#downloadPdf')).toBeDisabled();
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await expect(page.locator('.line-translation')).toContainText('新的人工譯文');
});


test('annotation UI contains neither local AI alignment nor uncertainty prefixes',async({page})=>{
 await page.route('https://api.mymemory.translated.net/**',route=>route.fulfill({json:{responseStatus:200,responseData:{translatedText:'? 不確定詞義'}}}));
 await page.goto('/');
 await expect(page.locator('#runLocalAI')).toHaveCount(0);
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#source').fill('사랑해');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await expect(page.locator('#output')).not.toContainText('(?');
 await expect(page.locator('#stats')).not.toContainText('（?）');
});

test('free Korean dictionary fills missing words without overwriting Hanja',async({page})=>{
 await page.route('https://api.mymemory.translated.net/**',route=>route.fulfill({json:{
  responseStatus:200,responseData:{translatedText:'我看見一隻松鼠'}
 }}));
 await page.route('**/krdict/**',route=>{
  return route.fulfill({json:{'다람쥐':[[['松鼠','一種小動物']]]}});
 });
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#source').fill('다람쥐');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await expect(page.locator('#output')).toContainText('다람쥐(松鼠)');
 await expect(page.locator('#runLocalAI')).toHaveCount(0);
});

test('word coverage reports missing and dictionary-sourced counts without AI alignment',async({page})=>{
 await page.route('https://api.mymemory.translated.net/**',route=>
   route.fulfill({json:{responseStatus:200,responseData:{translatedText:'松鼠'}}}));
 await page.route('**/krdict/**',route=>
   route.fulfill({json:{'다람쥐':[[['松鼠','小動物']]]}}));
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#source').fill('다람쥐');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await expect(page.locator('#stats')).toContainText('開源詞典補充 1');
 await expect(page.locator('#stats')).toContainText('未標註 0');
 await expect(page.locator('#runLocalAI')).toHaveCount(0);
});
test('annotating a sentence no longer invokes deleted-word retranslation',async({page})=>{
 const requests=[];
 await page.route('https://api.mymemory.translated.net/**',route=>{
  requests.push(new URL(route.request().url()).searchParams.get('q'));
  return route.fulfill({json:{responseStatus:200,responseData:{translatedText:'今天晚上要散步'}}});
 });
 await page.route('**/krdict/**',route=>route.fulfill({json:{}}));
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#source').fill('오늘 밤 산책할 거야');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 assertNoDeletedRequests(requests);
});
function assertNoDeletedRequests(requests){
 // The complete Korean sentence is translated once; remaining requests must
 // be isolated vocabulary, never a sentence with a word removed.
 const full='오늘 밤 산책할 거야';
 for(const query of requests){
  if(query===full)continue;
  if(query.includes(' ')&&query!==full)throw new Error('Unexpected deleted-word translation: '+query);
 }
}

test('automatic browser sentence translator overrides MyMemory without a second button',async({page})=>{
 await page.addInitScript(()=>{
  window.Translator={
   availability:async()=> "available",
   create:async()=>({translate:async()=> "我喜歡自由"})
  };
 });
 let sentenceRequests=0;
 await page.route('https://api.mymemory.translated.net/**',route=>{
  const q=new URL(route.request().url()).searchParams.get('q');
  if(q==='자유를 좋아해')sentenceRequests++;
  return route.fulfill({json:{responseStatus:200,responseData:{translatedText:'舊的翻譯'}}});
 });
 await page.route('**/krdict/**',route=>route.fulfill({json:{}}));
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await expect(page.locator('#enableBrowserTranslator')).toHaveCount(0);
 await page.locator('#source').fill('자유를 좋아해');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 await page.locator('#toggleChinese').click();
 await expect(page.locator('#output')).toContainText('我喜歡自由');
 if(sentenceRequests)throw new Error('The browser translator should handle the entire Korean line');
});
test('mixed Latin+Hangul tokens keep Korean particles out of loanwords and allow editing line translations',async({page})=>{
 await page.route('https://api.mymemory.translated.net/**',route=>route.fulfill({json:{
  responseStatus:200,responseData:{translatedText:'機器翻的初版譯文'}
 }}));
 await page.route('**/krdict/**',route=>route.fulfill({json:{}}));
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled({timeout:30000});
 await page.locator('#source').fill('Routine도 attitude까지');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 const loans=await page.locator('#output .word.loan').allInnerTexts();
 expect(loans).toEqual(['Routine','attitude']);
 await page.locator('#toggleChinese').click();
 await expect(page.locator('.line-translation')).toContainText('機器翻的初版譯文');
 await page.locator('.line-translation').first().click();
 await expect(page.locator('#lineEditor')).toBeVisible();
 await page.locator('#lineEditText').fill('連生活習慣和態度都不同');
 await page.locator('#saveLineEdit').click();
 await expect(page.locator('#lineEditor')).not.toBeVisible();
 await expect(page.locator('.line-translation')).toHaveText('連生活習慣和態度都不同');
});

test('scoped corrections keep repeated words independent and privacy mode uses same-origin dictionary',async({page})=>{
 const remote=[];
 await page.route('https://api.mymemory.translated.net/**',route=>{remote.push(route.request().url());return route.abort();});
 await page.addInitScript(()=>{Object.defineProperty(window,'Translator',{value:undefined,configurable:true});});
 await page.goto('/');
 await page.locator('summary').filter({hasText:'翻譯隱私'}).click();
 await page.locator('#localTranslation').check();
 await page.locator('#source').fill('다람쥐\n다람쥐');
 await page.locator('#annotate').click();
 const words=page.locator('#output .word').filter({hasText:'다람쥐'});
 await expect(words.first()).toContainText('松鼠',{timeout:45000});
 await words.first().click();
 await expect(page.locator('#wordDetails')).toContainText('KRDICT 41447-1');
 await expect(page.locator('#wordDetails')).toContainText('例句');
 await page.locator('#editGloss').fill('第一處');
 await page.locator('#saveEdit').click();
 await expect(words.first()).toContainText('第一處');
 await expect(words.nth(1)).toContainText('松鼠');
 await words.nth(1).click();
 await page.locator('#editScope').selectOption('global');
 await page.locator('#editGloss').fill('個人詞義');
 await page.locator('#saveEdit').click();
 await expect(words.first()).toContainText('第一處');
 await expect(words.nth(1)).toContainText('個人詞義');
 await page.reload();
 await page.locator('summary').filter({hasText:'翻譯隱私'}).click();
 await page.locator('#localTranslation').check();
 await page.locator('#source').fill('다람쥐');
 await page.locator('#annotate').click();
 await expect(words.first()).toContainText('個人詞義',{timeout:45000});
 expect(remote).toEqual([]);
});

test('imports, exports and clears a personal glossary without changing unrelated storage',async({page})=>{
 await page.goto('/');
 await expect(page.locator('#annotate')).toBeEnabled();
 await page.locator('summary').filter({hasText:'自訂詞表與快取'}).click();
 const data={'눈':{type:'native',gloss:'眼睛'}};
 await page.locator('#loadGlossary').setInputFiles({name:'words.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await expect(page.locator('#notice')).toContainText('已匯入 1 筆');
 const downloaded=page.waitForEvent('download');
 await page.locator('#saveGlossary').click();
 const file=await downloaded;
 const fs=await import('node:fs/promises');
 expect(JSON.parse(await fs.readFile(await file.path(),'utf8'))['눈'].gloss).toBe('眼睛');
 await page.evaluate(()=>localStorage.setItem('unrelated','keep'));
 page.on('dialog',dialog=>dialog.accept());
 await page.locator('#clearMtCache').click();
 await expect(page.locator('#notice')).toContainText('已清除翻譯快取');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('korean-lyrics-custom-v1'))['눈'].gloss)).toBe('眼睛');
 await page.locator('#clearGlossary').click();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('korean-lyrics-custom-v1')))).toEqual({});
 expect(await page.evaluate(()=>localStorage.getItem('unrelated'))).toBe('keep');
});

test('real KRDICT evidence distinguishes a street from distance and respects a subtitle edit',async({page})=>{
 await page.goto('/');
 await page.locator('.optional-translation summary').click();
 await page.locator('#localTranslation').check();
 await page.locator('#source').fill('거리');
 await page.locator('#providedChinese').fill('走在街上');
 await page.locator('#annotate').click();
 const word=page.locator('#output .word').first();
 await expect(word).toContainText('大街',{timeout:45000});
 await page.locator('#toggleChinese').click();
 await page.locator('#output .line-translation').first().click();
 await page.locator('#lineEditText').fill('距離很遠');
 await page.locator('#saveLineEdit').click();
 await expect(word).toContainText('距離');
});

test('secondary dictionary follows subtitle edits and restores the original source',async({page})=>{
 await page.goto('/');
 await page.locator('.optional-translation summary').click();
 await page.locator('#localTranslation').check();
 await page.locator('#source').fill('창문을 열어요');
 await page.locator('#providedChinese').fill('打開窗戶');
 await page.locator('#annotate').click();
 const word=page.locator('#output .word[title*="維基詞典"]').first();
 await expect(word).toContainText('打開',{timeout:12000});
 await page.locator('#toggleChinese').click();
 await page.locator('#output .line-translation').first().click();
 await page.locator('#lineEditText').fill('開窗戶');
 await page.locator('#saveLineEdit').click();
 await expect(word).toHaveCount(0);
 await expect(page.locator('#output .word').filter({hasText:'열어요'})).toContainText('開');
});

test('contextual labels distinguish noun and verb senses and retain Hanja evidence',async({page})=>{
 test.setTimeout(60000);
 await page.goto('/');
 await page.locator('.optional-translation summary').click();
 await page.locator('#localTranslation').check();
 const source=['해가 떠요','물에 떠요','마음이 설레요','정신을 잃었다','거리를 걸어요'];
 await page.locator('#source').fill(source.join('\n'));
 await page.locator('#providedChinese').fill(['太陽升起','漂浮在水面','心動','失去意識','走在街道上'].join('\n'));
 await page.locator('#annotate').click();
 const lines=page.locator('#output .lyric-line');
 await expect(lines).toHaveCount(source.length,{timeout:45000});
 for(const [i,label] of ['升起','漂浮','心動','意識','街道'].entries()){
  await expect(lines.nth(i).locator('.gloss').filter({hasText:label})).toHaveCount(1,{timeout:15000});
 }
 await expect(lines.nth(3).locator('.word').first()).toHaveAttribute('title',/精神/);
});

test('a Korean idiom remains editable and never changes another occurrence',async({page})=>{
 test.setTimeout(60000);
 await page.goto('/');
 await page.locator('.optional-translation summary').click();
 await page.locator('#localTranslation').check();
 await page.locator('#source').fill('너는 내 가슴에 못을 박았어\n나무에 못을 박았어');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 const idiom=page.locator('#output [data-translation-source="KRDICT-idiom"]');
 await expect(idiom).toHaveCount(1);
 await expect(idiom).toContainText('傷透心');
 await idiom.click();
 await expect(page.locator('#wordDetails')).toContainText('가슴에 못을 박다');
 await page.locator('#editGloss').fill('傷了我的心');
 await page.locator('#saveEdit').click();
 const words=page.locator('#output .word').filter({hasText:'박았어'});
 await expect(words.first()).toContainText('傷了我的心');
 await expect(words.nth(1)).not.toContainText('傷了我的心');
});

test('a split idiom uses only the preceding lyric and preserves stanza and punctuation boundaries',async({page})=>{
 test.setTimeout(60000);
 await page.goto('/');
 await page.locator('.optional-translation summary').click();
 await page.locator('#localTranslation').check();
 await page.locator('#source').fill('너는 내 가슴에 못을\n박았어\n가슴에 못을.\n박았어\n가슴에 못을\n\n박았어');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 const verbs=page.locator('#output .word').filter({hasText:'박았어'});
 await expect(verbs).toHaveCount(3);
 await expect(verbs.first()).toContainText('傷透心');
 await expect(verbs.nth(1)).not.toContainText('傷透心');
 await expect(verbs.nth(2)).not.toContainText('傷透心');
 await verbs.first().click();
 await expect(page.locator('#wordDetails')).toContainText('上一行搭配「못을」');
 await page.locator('#editGloss').fill('令我傷心');
 await page.locator('#saveEdit').click();
 await expect(verbs.first()).toContainText('令我傷心');
 await expect(verbs.nth(2)).not.toContainText('令我傷心');
});

test('stanza clues distinguish a star on stage from a star in the sky and remain editable',async({page})=>{
 test.setTimeout(60000);
 await page.addInitScript(()=>Object.defineProperty(window,'Translator',{value:undefined,configurable:true}));
 await page.goto('/');
 await page.locator('.optional-translation summary').click();
 await page.locator('#localTranslation').check();
 await page.locator('#source').fill('무대에 선 가수\n사람들의 인기를 얻고\n그대는 나의 별\n위대한 업적을 남겼어\n\n밤하늘의 달\n저 멀리\n그대는 나의 별\n망원경으로 바라봐');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 const stars=page.locator('#output .word').filter({hasText:'별'});
 await expect(stars).toHaveCount(2);
 await expect(stars.first()).toHaveAttribute('data-translation-source','KRDICT-figurative');
 await expect(stars.first()).toContainText('巨星');
 await expect(stars.nth(1)).toContainText('星星');
 await stars.first().click();
 await expect(page.locator('#wordDetails')).toContainText('詞典比喻義');
 await expect(page.locator('#wordDetails')).toContainText('第 2 行「인기」');
 await expect(page.locator('#editGloss')).toHaveValue('巨星');
 await page.locator('#editGloss').fill('我的偶像');
 await page.locator('#saveEdit').click();
 await expect(stars.first()).toContainText('我的偶像');
 await expect(stars.nth(1)).toContainText('星星');
});

test('auxiliaries and complete surface forms can finish long idioms across a break',async({page})=>{
 test.setTimeout(60000);
 await page.addInitScript(()=>Object.defineProperty(window,'Translator',{value:undefined,configurable:true}));
 await page.goto('/');
 await page.locator('.optional-translation summary').click();
 await page.locator('#localTranslation').check();
 await page.locator('#source').fill('물불을 가리지\n않고\n\n꿈도 못\n꾸다\n\n꿈도 못.\n꾸다');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 const phrases=page.locator('#output [data-translation-source="KRDICT-idiom"]');
 await expect(phrases).toHaveCount(2);
 await expect(phrases.first()).toContainText('赴湯蹈火');
 await expect(phrases.nth(1)).toContainText('想都不敢想');
 const words=page.locator('#output .word').filter({hasText:'꾸다'});
 await expect(words.nth(1)).not.toContainText('想都不敢想');
 await words.first().click();
 await expect(page.locator('#wordDetails')).toContainText('꿈도 못 꾸다');
 await page.locator('#editGloss').fill('不敢做夢');
 await page.locator('#saveEdit').click();
 await expect(words.first()).toContainText('不敢做夢');
 await expect(words.nth(1)).not.toContainText('不敢做夢');
});

test('learner-grade fallback and transitive patterns retain the adjacent Korean evidence',async({page})=>{
 test.setTimeout(60000);
 await page.addInitScript(()=>Object.defineProperty(window,'Translator',{value:undefined,configurable:true}));
 await page.goto('/');
 await page.locator('.optional-translation summary').click();
 await page.locator('#localTranslation').check();
 await page.locator('#source').fill('새로운 국가\n\n국가를 불렀다\n\n모자를 쓰고\n\n사랑의 노래');
 await page.locator('#annotate').click();
 await expect(page.locator('#loading')).toBeHidden({timeout:45000});
 const word=t=>page.locator('#output .word').filter({hasText:t});
 await expect(word('국가').first()).toContainText('國家');
 await expect(word('국가').nth(1)).toContainText('國歌');
 await expect(word('불렀다')).toContainText('唱');
 await expect(word('사랑')).toContainText('愛');
 await expect(word('쓰고')).toContainText('戴');
 await word('쓰고').click();
 await expect(page.locator('#wordDetails')).toContainText('參考受詞「모자를」');
 await page.locator('#editGloss').fill('戴著');
 await page.locator('#saveEdit').click();
 await expect(word('쓰고')).toContainText('戴著');
 await expect(word('국가').first()).toContainText('國家');
 await expect(word('국가').nth(1)).toContainText('國歌');
});

test('local Korean vectors and Chinese synonyms show their evidence and preserve user corrections',async({page})=>{
 test.setTimeout(90000);
 await page.addInitScript(()=>Object.defineProperty(window,'Translator',{value:undefined,configurable:true}));
 await page.goto('/');
 await page.locator('.optional-translation summary').click();
 await page.locator('#localTranslation').check();
 await page.locator('#source').fill('선수와 감독');
 await page.locator('#annotate').click();
 const coach=page.locator('#output [data-translation-source="KRDICT-vector"]').filter({hasText:'감독'});
 await expect(coach).toContainText('教練',{timeout:45000});
 await coach.click();
 await expect(page.locator('#wordDetails')).toContainText('韓文詞向量推定');
 await page.locator('#editGloss').fill('總教練');
 await page.locator('#saveEdit').click();
 await expect(page.locator('#output')).toContainText('總教練');
 await page.locator('#source').fill('기상 예보');
 await page.locator('#providedChinese').fill('天氣預報');
 await page.locator('#annotate').click();
 const weather=page.locator('#output [data-translation-source="KRDICT-synonym"]').filter({hasText:'기상'});
 await expect(weather).toContainText('氣象',{timeout:20000});
 await weather.click();
 await expect(page.locator('#wordDetails')).toContainText('中文譯文「天氣」與詞典譯名近義');
});

test('derived words, auxiliaries and counters keep their roles without Chinese hints',async({page})=>{
 test.setTimeout(60000);
 await page.addInitScript(()=>Object.defineProperty(window,'Translator',{value:undefined,configurable:true}));
 await page.goto('/');
 await page.locator('.optional-translation summary').click();
 await page.locator('#localTranslation').check();
 await page.locator('#source').fill('날 사랑하지 마\n널 보고 싶어\n네 시\n해가 뜨는 날\n미안해\n차가운 모래에 맨발을 묻어\n네 손을 잡고 싶어');
 await page.locator('#annotate').click();
 const lines=page.locator('#output .lyric-line');
 await expect(lines).toHaveCount(7,{timeout:45000});
 for(const [i,labels] of [['我','愛','不要'],['你','想要'],['四','點'],['太陽','日子'],['抱歉'],['光腳'],['你的','想要']].entries()){
  for(const label of labels)await expect(lines.nth(i)).toContainText(label);
 }
 await expect(lines.first()).not.toContainText(/舍廊|夏至/);
 await expect(lines.nth(4)).not.toContainText('太陽');
});
