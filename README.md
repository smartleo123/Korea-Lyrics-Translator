# Korea Lyrics Translator｜韓語歌詞詞源標註

[**開啟網站**](https://smartleo123.github.io/Korea-Lyrics-Translator/) · [測試與部署](https://github.com/smartleo123/Korea-Lyrics-Translator/actions)

免費的韓文歌詞學習工具。自動標註漢字詞、固有詞與外來語，並提供逐行繁體中文翻譯；不需要 API Key。

## 主要功能

- 紅字標出韓文原字對應的詞根。中文解釋與原字不同時分開顯示，例如 기적(奇蹟)〔奇跡〕。依詞性和相鄰搭配核對詞根，保留韓文詞尾。點詞可看詞源和待確認的同音詞候選。[漢字評測與限制](benchmark/README.md#漢字原字第三版)

- 搜尋歌曲／歌手（LRCLIB），或自行貼上韓文歌詞。
- 依韓文詞形、詞典、韓文詞向量與中文近義詞選擇單一詞義。遇到跨行的名詞與動詞搭配，會參考上一行，保留原文與段落。
- 根據詞性分辨縮約代名詞、量詞和助動詞。遇到「名詞＋하다」會查完整詞義，例如「약속해」會說明「約定」，不將「해」單獨解讀為太陽。
- 有合適的多義詞時，可在結果區點「啟用 E5 選義」。第一次約下載 147 MB，在瀏覽器內運算，可取消或切回一般選義。
- 比對活用形、受詞和詞典句型。缺少線索的同音詞會參考學習級別，點詞可查看判斷依據。
- 同段前後行可協助區分字面義與比喻義。點詞可查看採用的詞典解釋與段落線索。
- 辨識韓文慣用語。點擊動詞或形容詞可查看完整搭配與繁中解釋。
- 支援自訂中文譯文、點擊修正詞義、全螢幕閱讀及字體調整。
- 複製標註文字、下載 HTML 或 PDF。

詞義修正預設只套用所選位置。選擇「所有歌曲」可儲存、匯出及匯入自訂詞表。在「中文譯文與翻譯隱私」可停用 MyMemory，整句和單字都適用。

## 技術與資料來源

- 原字索引採用[國立國語院韓國語基礎詞典原語與相鄰搭配](https://github.com/spellcheck-ko/korean-dict-nikl-krdict/tree/e7249562dca526461a347eb2cc5a2e67a17c4488)、[韓中綜合辭典的標準國語大辭典詞目與釋義](https://github.com/ongocompany/hanjadict-data/releases/tag/v2026.10.22)（衍生資料採 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)）與 [libhangul 詞表](https://github.com/libhangul/libhangul/blob/7aa71a1477093f8e26598e702bb74a08d880bf51/data/hanja/hanja.txt)。[資料授權及修改說明](https://smartleo123.github.io/Korea-Lyrics-Translator/krdict/01516acf2c5c9796e3ccfe2b89b1d75a7536b5a1/origins-LICENSE.txt)

- 形態分析：[Garu](https://github.com/ongjin/garu)、[Kiwi](https://github.com/bab2min/Kiwi)（通過品質檢查才啟用，否則回退 Garu）。
- 詞典：[HanjaHanja](https://github.com/ongocompany/hanjahanja-dict)、[韓國語基礎詞典](https://github.com/basickorean/basickorean-vocab)（衍生詞典資料採 [CC BY-SA 2.0 KR](https://creativecommons.org/licenses/by-sa/2.0/kr/)）。
- 進階選義以 29,997 筆韓文例句訓練選義層，使用 [multilingual-E5-small](https://huggingface.co/intfloat/multilingual-e5-small) 的 [ONNX 量化版](https://huggingface.co/Xenova/multilingual-e5-small)。[模型及執行環境授權](https://smartleo123.github.io/Korea-Lyrics-Translator/e5/761b726d/NOTICE.txt)。
- 翻譯：優先使用自訂譯文、瀏覽器 Translator，不支援時回退 [MyMemory](https://mymemory.translated.net/)；使用 OpenCC 轉換繁體中文。
- 歌詞：[LRCLIB](https://lrclib.net/)。本專案不內建歌詞全文。

## 本機開發

```bash
npm ci
python3 scripts/build-krdict.py
node scripts/build-topics.mjs
python3 -m pip install numpy==2.3.5 scipy==1.17.0
node scripts/build-semantics.mjs
node scripts/prepare-e5.mjs
python3 .github/scripts/build_dict.py
node scripts/copy-model.mjs
npm test
python3 -m unittest discover -s benchmark
npm run build
npx playwright install chromium
npm run test:e2e
```

推送 main 後由 GitHub Actions 測試及部署至 GitHub Pages。最新數據見 [E5 例句微調比較](benchmark/e5-tuning.md) 與 [韓文詞向量及中文近義詞比較](benchmark/semantic-results.md)，詳細方法與實驗見 [Benchmark](benchmark/README.md)，舊版開發紀錄見 [歷史紀錄](benchmark/history.md)。

## 注意事項

機器翻譯與詞義消歧仍可能出錯，未確認的詞義不強行顯示。95% 詞義準確率為研究目標，並非已達成的真實歌詞準確率。外部翻譯可能傳送原文至第三方，請勿輸入敏感資料。歌曲搜尋受來源收錄與查詢限制，請遵守歌詞著作權及各資料來源授權。
