# 陌生語料驗證｜2026-12-12

比較 [cc7283d](https://github.com/smartleo123/Korea-Lyrics-Translator/commit/cc7283d) 和 [9f39a8b](https://github.com/smartleo123/Korea-Lyrics-Translator/commit/9f39a8b)。兩版都使用同一個測試程式、Kiwi、漢字資料與詞典。這次沒有依測試結果修改正式模型、詞庫或選詞規則。

## 結果

下列分母包含無法判定、未標註和未命中的詞。各組來源及計分方式不同，請分開解讀。

| 語料與輸入 | 舊版命中 | 新版命中 | 新版比率 |
|---|---:|---:|---:|
| NTREX 新聞，提供對應繁中譯文 | 498/840 | 507/840 | 60.36% |
| NTREX 新聞，只有韓文 | 399/840 | 403/840 | 47.98% |
| NTREX 新聞，錯位的中文譯文 | 398/840 | 405/840 | 48.21% |
| Tatoeba 短句，只有韓文 | 64/128 | 65/128 | 50.78% |
| 原創歌詞風格對照句，提供繁中譯文 | 52/60 | 52/60 | 86.67% |
| 原創歌詞風格對照句，只有韓文 | 29/60 | 30/60 | 50.00% |
| 原創歌詞風格對照句，對調同一詞的兩份譯文 | 3/60 | 3/60 | 5.00% |

- NTREX 新版有中文時，507 個結果對應目標義項、89 個對應其他義項、234 個無法唯一對應、10 個缺少標註。只取 596 個能對回唯一義項的結果，命中 85.07%。這個條件式比率會排除大量困難案例。直接選詞典第一義的參照值為 501/840，這個參照沒有經過畫面標註流程。目標為非第一義的 339 個案例中，新版有中文時命中 170 個，只有韓文時命中 79 個。
- 在 NTREX 有中文的條件下，新版相對舊版新增命中 13 個、原本命中但失去 4 個。以詞根為單位重抽 5,000 次，淨改善約 1.07 個百分點，95% 重抽區間約 +0.12 至 +2.16 個百分點。只有韓文時則為 −0.66 至 +1.68 個百分點。區間只反映本次詞根抽樣，無法估計自動推定答案的誤差。
- Tatoeba 只有韓文時，65 個命中、29 個對應其他義項、34 個未能唯一對應。新版比舊版多 1 個命中。兩個外部語料以名詞為主，NTREX 有 743 個名詞，Tatoeba 有 102 個名詞，不能代表動詞或整首歌的表現。
- 另看分詞根雜湊時保留的 test 組，NTREX 有中文 85/167，無中文 70/167，Tatoeba 無中文 15/29。其他外部句子雖是新句子，詞根仍可能出現在模型訓練中。
- 原創對照題的 30 個詞中，兩種意思都答對的詞有 22 個，移除中文後只剩 3 個。這些是模型撰寫的測試例，採用事先列出的同義詞精確比對，可能漏算合理的同義詞。提供的繁中譯文不是網站即時機譯，錯位實驗只用於檢查系統對提示的依賴程度。

## 語料與方法

1. [NTREX-128](https://github.com/MicrosoftTranslator/NTREX/tree/468c6b69c7f6a75d31d4743d9daba2af566cc18d) 由 Federmann、Kocmi、Xin（2022）發布，CC BY-SA 4.0。自 1,997 行中保留 1,995 個去重句，10,514 個候選詞中，663 句的 840 個詞例符合條件，共 322 個詞根。使用臺灣繁體譯文，錯位實驗改用下一筆入選句子的譯文。
2. [Tatoeba](https://tatoeba.org/) 公開匯出檔先排除舊版兩批韓中平行句及固定題的韓文原句，僅取 5 至 55 個字元、至少兩種外語直接連結的句子。共 1,363 句，2,417 個候選詞中有 121 句的 128 個詞例符合條件，共 82 個詞根。沒有轉載原句。
3. 兩組都排除固定 188 題的詞根、句內重複的分析詞形，以及與該詞 KRDICT 例句相同的句子。以英文、日文、法文、西班牙文和俄文詞典標籤比對各語言文本。每種語言只能支持一個義項才能投票，至少兩種語言同意，且沒有相反票才採用。中文譯文不參加投票。只在該詞的基礎詞典中文標籤中能唯一對回義項時才能確定命中或其他義項。新造的同義詞、漢字詞及多個義項共用的標籤可能無法判定。外語投票仍有句中其他詞碰巧吻合、翻譯省略等偏差，無法替代人工標註。
4. [原創對照題](lyric-contrasts.tsv) 標明目標位置，每組兩義的可接受詞義互斥。未引用歌曲原文。測試使用明確位置，沒有從句子其他位置挑選命中詞。測試集已鎖定雜湊，後續再使用屬於回歸驗證。

## 重跑方式

GitHub Actions 的 Multilingual sense diagnostics 可手動執行。外部來源暫時失效時，不會阻止正式網站部署。固定 60 句對照題則每次部署都會執行。所有數據在 benchmark/results 產生，只有不含外部語料原文的結果檔上傳至 Actions。

本機先依部署流程準備模型及詞典，再將 LANG_DICT 及 NTREX 環境變數指向對應的 Git 工作目錄。詞典使用 [basickorean-vocab](https://github.com/basickorean/basickorean-vocab/tree/01516acf2c5c9796e3ccfe2b89b1d75a7536b5a1) 同版的五種外語分片。兩份外部資料的版本由程式檢查。

```sh
node benchmark/lyric-contrasts.mjs
node benchmark/independent-panel.mjs
TATOEBA_EXPANDED=1 python3 benchmark/fetch-tatoeba.py
python3 benchmark/prepare-short-panel.py
node benchmark/independent-panel.mjs --short
node benchmark/paired-panel.mjs old/ntrex-diagnostic.json benchmark/results/ntrex-diagnostic.json
```

最後一行需要先保存舊版結果。若比較上述兩個版本，在各版本的獨立工作目錄中放入同一版 independent-panel、independent-metrics、panel-runner、lyric-contrasts 程式和 TSV，並共用同一份 public 資料、short-panel.json 及語料快照。Tatoeba 定期更新。這次的 sentences.tar.bz2 SHA-256 為 `e8093d9b7ab364e39b544a862a1fc043e6667112d3e73da13603755c8d22c960`，links.tar.bz2 為 `e13d97e4a4f7ccf0bc02b3498f6e1b4e10889f3bec006e1b43d3c54f39de486e`。
