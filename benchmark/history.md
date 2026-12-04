# 歷史開發紀錄（封存）

以下為精簡 README 前的原始說明，包含已停用策略與過往測試數量，**不是現行功能規格**。最新功能以根目錄 README 與程式碼為準，測試方法見 [benchmark/README.md](README.md)。

# Korea Lyrics Translator｜韓語歌詞詞源標註

[開啟網站](https://smartleo123.github.io/Korea-Lyrics-Translator/)

貼上韓文歌詞或搜尋歌名／歌手，自動標註漢字詞、固有詞與外來語，並可切換顯示逐行繁體中文譯文。保留貼上的換行、空行與原有段落，支援點擊修正詞義、下載獨立 HTML 與直接下載 PDF。

## 歌曲搜尋（LRCLIB）

為了簡化操作並避免 先前資料來源的 503 和多份曲目清單，網站已恢復最初的 **LRCLIB 單一搜尋方案**：

- 輸入歌名後查找相關版本；可加上歌手名稱縮小結果。
- 輸入歌手名稱後查找相關歌曲，同名錄音版本會合併顯示，必要時選擇版本。
- 選擇「帶入歌詞」後會檢查內容是否含有韓文原詞；英文或羅馬拼音歌詞不會覆蓋原本貼上的歌詞。
- 原本自行貼上韓文歌詞的功能完全保留。

**限制：** LRCLIB 公開搜尋單次最多回傳約 20 筆結果，沒有完整歌手作品清單的分頁介面。此版本以搜尋簡單、直接取得歌詞為優先，不會宣稱可列出所有歌曲。LRCLIB 來源：[lrclib.net](https://lrclib.net/)。

## 上下文優先的標註流程（2026-11 修正版）

1. **先取得整句繁體中文**：優先使用使用者提供的中文，否則使用 MyMemory 翻譯每行韓文並快取。
2. **Garu 斷詞及詞源分類**：原文不修改；漢字詞源只由韓語詞典／形態分析決定，不能根據中文逆推。
3. **句子差異對位（新）**：對最多 12 個優先候選詞，嘗試將該韓文詞從原句移除，再由同一翻譯服務翻譯一次，比較兩份中文的共同前後文。只有其餘句子翻譯足夠穩定、差異清晰時，才把差異片語用作該詞的語境意思。**不是針對歌曲建立固定翻譯表**，也不會在對位不成立時自行猜測意思。
4. **詞典與未對位詞彙補譯**：保留原有詞典及 MyMemory 單字補譯，避免大量漏標。單字補譯的快取改成「韓文單字＋原始歌詞句子」共同索引，避免先前歌曲的錯誤意思污染新的歌詞；原本的舊單字快取不再沿用。
5. **分開呈現漢字與語意**：例如能可靠對位的漢字詞顯示「漢字寫法 · 語境中文」，不把漢字字形誤認為歌詞中唯一的意思。最後才一次輸出原文、註解及可切換的逐行中文譯文，HTML／PDF／全螢幕閱讀同步支援。

**限制與效能**：MyMemory 不支援真正的逐詞對齊；差異對位是基於兩份翻譯的穩定性判斷，不是具備語意理解的模型。句子刪詞後的翻譯有可能不穩定，這時不強行套用；仍可能有不準確的詞典或單字機譯。每次新增的對比翻譯最多 12 筆，會增加第一次處理歌詞的時間並受到免費 API 額度限制；已完成的對位快取於本機。若使用者自行修改詞義，以其修改為優先。

## 韓文標註與翻譯

- [Garu](https://github.com/ongjin/garu) WebAssembly 形態分析，在瀏覽器裡辨識詞性、部分語尾與助詞。
- [HanjaHanja Dictionary](https://github.com/ongocompany/hanjahanja-dict) 漢字詞資料，提供數萬個韓語漢字詞條。對同音不同義詞保留候選，部分詞依保守上下文規則協助選字。
- 常用固有詞／口語活用詞提供繁體中文釋義；缺漏時預設嘗試免費 MyMemory API 補譯。翻譯有快取、速率限制、請求超時及失敗中止機制，機譯仍可能不準確。
- 紅色為漢字詞、白色為固有詞、紫色為外來語。詞旁註解直接顯示；不顯示「待確認」或 `≈` 字樣，但不表示所有詞都有可靠詞義。
- 結果區右上角可切換逐行中文翻譯。若你有可合法使用的官方中文譯文，可以自行貼上優先使用；沒有提供的行再嘗試 MyMemory。**網站不會宣稱機器翻譯是官方譯文**。
- 結果可點擊校正，修改後的詞義儲存在此瀏覽器的本機資料中；已移除詞庫檔案匯入／匯出按鈕。翻譯中文字會傳送至第三方服務，請勿貼入敏感內容。

## 全螢幕歌詞閱讀

標註完成後，可在右側結果區按「⛶ 全螢幕閱讀」，將韓文歌詞與詞源註解以 30px 大字在全視窗閱讀。A＋／A− 可調整 20–54px 字體大小並記住瀏覽器偏好；原始分段、詞源顏色與已顯示的逐行中文翻譯會一同呈現。按 Esc 或「退出全螢幕」回到編輯頁面。此閱讀模式採用全視窗對話框，不會更改原本的字體大小或歌詞內容。

## PDF 匯出

結果區新增「下載 PDF」，在瀏覽器本機以 html2pdf.js 產生檔案，保留韓文詞源註解、顏色、段落與可選的逐行中文翻譯；無需另外上傳至 PDF 服務。PDF 以高解析度畫面渲染，因此內容主要以圖片方式保留，不等同可搜尋或選取文字的 PDF。若需要可複製的純文字，可使用 HTML 下載或「複製標註文字」。

## 開發與部署

```bash
npm install
python3 .github/scripts/build_dict.py
node scripts/copy-model.mjs
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

GitHub Actions 每次推送 `main` 會產生辭典、建置網站、執行 Node 單元測試與 Chromium Playwright 測試，通過後才部署 GitHub Pages。

## 開源與授權注意

- Garu 原始碼使用 Apache-2.0；其辭典模型依原專案 NOTICE／附屬授權處理，請詳閱 [Garu NOTICE](https://github.com/ongjin/garu/blob/main/NOTICE)。
- HanjaHanja 衍生自韓國國立國語院辭典資料，詞表與產出的 `hanja-dict.json` 依 **CC BY-SA 2.0 KR** 署名／相同方式分享要求使用。來源：[HanjaHanja 專案](https://github.com/ongocompany/hanjahanja-dict)。
- 本專案不內建歌詞全文，使用者應遵守歌詞供應者條款及相關著作權。

## Garu 詞幹查詢與保守語境翻譯

Garu 詞幹只在詞性與詞幹資訊完整、且詞典確實收錄詞條時，才以基本形（動詞／形容詞 + 다；名詞保留原詞根）查找中文詞義。該查詢不改動歌詞原字形、漢字詞源或人工修正。缺乏完整形態資訊時不猜測活用規則。刪詞重翻僅在完整句子譯文差異極小且原詞沒有任何詞義時才用來補缺；不會覆蓋人工、詞典或其他已知註解。每次最多執行 4 筆此類比對，並使用新版快取隔離舊的不可靠結果。

### 開源韓中詞典（無 API Key）

當 Garu / 內建詞典沒有取得中文詞義時，網站按需讀取 [basickorean-vocab](https://github.com/basickorean/basickorean-vocab) 依韓文首字拆分的中文詞典 shard。該資料出自韓國國立國語院「韓國語基礎詞典」，採 [CC BY-SA 2.0 KR](https://creativecommons.org/licenses/by-sa/2.0/kr/) 授權；本專案保留署名並不將資料混成私有詞庫。遠端 shard 版本固定為 `01516acf2c5c9796e3ccfe2b89b1d75a7536b5a1`，避免無預警變更。詞典「簡體中文」以 opencc-js 轉為臺灣繁體，僅取單一無歧義的簡短詞義。多義或資料不可用時不強行猜測，使用者詞義／可靠漢字詞源永遠優先。外部詞典需要網路，但不需要 API Key 或 AI 模型；若 CDN 無法連線則回退到既有流程。

### 2026-11：詞典覆蓋率與可靠性改善

1. 外部韓中詞典不再默默截斷前 32 個首音節分片；提供可選 `maxShards` 預算時，結果明確回報 `skippedShards`。
2. 以限量 LRU 形式保留近期查過的詞典分片，重複歌詞共享同一下載；錯誤下載不永久快取。
3. 移除執行流程中以「刪掉一個韓文詞後重翻整句」推定單字中文的策略，減少誤標與額外免費 API 呼叫。此策略的單元測試仍可作為研究用途，不再參與正式標註。
4. 在原本的狀態列顯示「開源詞典補充」與「未標註」數量，統計以實際可見的中文為準。單字詞典詞義與完整句子機譯仍屬不同證據，不會混用為漢字詞源。

5. （舊策略，已停用）多義詞曾以「／」分隔顯示；目前自動選出單一義項。

### 單詞只顯示單一詞義（2026-11）

新詞義選擇器會從有來源的繁體中文詞典義項，依「整句中文包含完整詞義 → 中文雙字重疊 → 詞典既有排序」挑選一個結果；不呼叫任何 AI API，也不再以「／」堆疊多個義項。人工修正與真正的漢字字形原樣保留。這是一種規則式機率近似，不能保證每次都能選到語境最合適的翻譯。Garu 可辨認的複合名詞與助詞也會合併查詞，減少沒有標註的韓文。

### 有詞典佐證的活用詞補查

對尚無中文詞義的動詞／形容詞，以及極少數具有「受詞＋疑似活用詞」證據的漢字同音詞，會按需查詢韓國語基礎詞典 `shards/core` 中的真實 `fm` 活用清單，再讀取已收錄的中文基本形。只有語境譯文與動詞義項相符，才可能把原本誤判的漢字名詞改標為固有詞。此處不是 AI 對齊，也不會合成任意韓文動詞詞形。外部詞典若無資料，保留原本標註。

### 2026-11 韓語文法誤標防護

先以 Garu 的詞性證據辨識口語代名詞縮約、否定副詞與依存名詞（例如 NP、MAG、NNB 等）。僅在辨識到相關文法或受詞修飾結構時，才優先於一般漢字／名詞詞典，避免將語法詞誤譯為同音的實物名詞；人工更正保持最高優先。不對歌曲建立固定答案表，也不使用外部 AI 對齊服務。整句翻譯的 MyMemory 品質仍是獨立限制，不能靠規則式詞彙比對保證句義正確。

## 免費整句翻譯來源與測試集

目前不設獨立啟用按鈕，直接按自動標註即可嘗試使用支援瀏覽器的原生 `Translator`（韓文 `ko` → 繁體中文 `zh-Hant`）。瀏覽器可能下載語言包；不支援或模型輸出不合格時回退 MyMemory。不需要 API Key，不是額外的 AI 詞組對齊介面，原有詞典及手動譯文仍優先。不同來源的快取相互隔離，避免舊的 MyMemory 錯譯遮蔽瀏覽器翻譯。

`benchmark/translation-cases.json` 保存 16 筆短的人工參考譯文與常見錯誤檢查點；`translation-evaluation.js` 是離線品質冒煙測試，不把答案寫進生產翻譯程式。這些關鍵字覆蓋率和禁用錯詞命中率不是 BLEU、COMET、人工評分，也不代表任何翻譯服務的實測準確率。評估實際翻譯來源需要先生成它的輸出再評分；沒有真實模型輸出不能聲稱效果提升。

### 利用詞典釋義消除多義誤判

中文詞典每個義項通常同時含有簡短標籤與完整解釋；單詞選義現在除了比對標籤，也會比對釋義與整句中文，改善如「清晰」與「聰慧」這類不同義項的語境判定。這是詞典證據排序，不是模型機率或硬編碼歌曲翻譯；若沒有語境證據仍依詞典次序。另以詞性證據區分韓語所有格限定詞（例如第一人稱「我的」）與名詞同形詞。

### 自動優先使用瀏覽器翻譯（2026-11）

原本單獨的啟用按鈕已移除。使用者直接按「自動標註歌詞」即可嘗試 Chrome Translator，若第一次使用需要下載語言包，會在同一次點擊手勢中觸發；不支援或載入失敗自動改用 MyMemory。非點擊事件觸發的自動分析只會載入已安裝的瀏覽器模型。保留人工譯文優先。新增韓文否定連接語法與診斷文字過濾；不寫入任何歌曲專屬翻譯答案。

### Translation regression repair
Automatic translation uses independent lines (browser first, MyMemory fallback); song-wide Chinese substring matching is no longer used for word senses. The sentence cache version is bumped to discard legacy stanza output. Grammar corrections require morphological evidence. Mixed-language segmentation and inline editing are retained.

## Kiwi pilot
Pinned kiwi-nlp 0.24.1 / official base model, worker-based optional morphology engine. CI initially evaluated 120 independently authored targeted morpheme/POS cases against Garu. It enables Kiwi only if target hit rate >=85% and no lower than Garu; this is not full token F1 or Chinese translation accuracy. No song-specific production answers. Model download is large and Garu remains fallback. Benchmark artifact includes actual per-case tokens. Original lyric text is preserved.

Expanded targeted morphology cases to 178; use CONG model files from the pinned official 0.24.1 archive. Cases are authored diagnostic probes, not a representative corpus or translation score.

### Reliability
Overlapping morpheme intervals retain their evidence in a shared display span. Whole-song Hanja guessing is disabled. Failed experimental Kiwi comparisons explicitly disable Kiwi without blocking ordinary Garu deployment; normal tests remain mandatory.

### Dictionary sense diagnostics
47 independently authored examples compare real pinned KRDICT output with reference Chinese context and an explicitly supplied lemma. This isolates sense selection from morphology and MT errors; substring acceptance is a diagnostic proxy, not human semantic accuracy. Network failures count as misses and are separately recorded. The diagnostic is not a deployment gate. Auxiliary predicates now retain the main lexical lemma when morphology identifies following VX auxiliaries.

### Follow-up audit
Standalone morphologically identified particles/endings are no longer sent as lexical words to dictionary/MT; meaningful postpositions retain their glosses. Sense diagnostics now contain 96 independently authored probes and compare dictionary-order baseline to reference-context ranking. This does not measure actual machine-translated context quality. Earlier button and multi-gloss documentation has been marked superseded.

### Korean source evidence experiment
The sense benchmark compares first-sense baseline, Chinese context, and Korean dictionary example evidence. Pairing requires identical group and sense counts. Experimental Korean ranking is disabled in production until measured; source examples are retrieved from the pinned dictionary rather than embedded song answers.

### Sense release gate
Preserve Chinese definition evidence when adding Korean examples. CI logs individual misses and improvements/regressions, and writes sense-quality.json. Production enables the experimental ranker only on full diagnostic coverage, zero network errors, a net improvement and no newly failing cases. This is a conservative development-set gate, not independent validation or real lyric accuracy.

### Expanded validation
32 new authored holdout sentences are scored separately (not yet independently human-reviewed). Candidate ranking uses dictionary POS and analyzed lexical roots; diagnostic labels are rejected, transient requests retried within a shared timeout. The release gate checks holdout non-regression. Annotation diagnostic executes real lexical components with Garu and reference Chinese, but is not a complete browser/MT/Hanja benchmark.

### Analyzer consistency and soft POS evidence
Use the same enabled Kiwi model in sense and annotation diagnostics, with Garu fallback. POS compatibility is now a bounded bonus rather than hard exclusion, so a mistaken POS cannot suppress strong Chinese evidence. Production also supplies Garu roots when Kiwi is unavailable. Existing test labels remain unchanged.

### Lexical prior correction
Generic native lexicon/lemma glosses may be replaced only by a dictionary-attested label with strictly stronger literal line evidence. Custom, grammatical and Hanja annotations stay protected. Lemmas are retained even if a generic gloss already exists. Annotation diagnostic now follows the deployed sense quality flag instead of forcing the experimental ranker.

### Live translation verification
CI now sends 28 public test sentences through the actual MyMemory line pipeline and reports coverage, keyword hits and forbidden phrases separately. No private user inputs are used by this CI. Browser Translator per-line calls have a timeout and automatic fallback. Incomplete line translation is reflected in the completion notice. Browser-local translation accuracy still requires a real supported browser language pack; the live benchmark is MyMemory only.

### Unseen-headword evaluation
60 newly authored examples across 30 lemmas absent from prior sense development/holdout sets. These are public, not blind third-party data, and must not be used for tuning if claimed as unseen. Release requires >=95% candidate keyword hit on this set, zero new regressions and previous criteria. Reference Chinese and gold lemmas are supplied, so this is not live translation accuracy. Historical translation tests now distinguish observed outputs from newly authored cases. Added reverse definition overlap as a generic candidate scoring experiment.

### External corpus diagnostic
Tatoeba direct Korean–Mandarin sentence links (CC BY 2.0 FR, https://tatoeba.org/en/downloads) are downloaded at CI time, sampled by stable hash, and identified by original sentence IDs. Up to 1,500 distinct source sentences and 500 silver sense cases; exclude all previous test headwords and cap each lemma at five. Labels are inferred only when exactly one dictionary sense has a literal Chinese reference match of at least two characters. Report Korean-only ranking separately to avoid treating the reference as unseen input. This is a biased silver diagnostic, NOT a human-labeled blind WSD test and not a release gate. Actual count depends on corpus and dictionary coverage. External download failure does not block deployment.

### Real-song browser diagnostic
A 100-song catalog spans artists, eras and styles. CI initially requests 20 songs, up to four distinct Korean lines per song, using real LRCLIB search/lyrics and the built browser app, without translation mocks. Exact normalized title matching and Korean script checks are required. Stable hash sampling; no raw lyrics or translations in artifacts, logs or repository. Reports retrieval success, rendered source preservation, subtitle presence, gloss coverage and diagnostic leaks, not semantic correctness. External provider availability, quota and human review remain limitations; benchmark failure does not block Pages. SONG_LIMIT and SONG_LINES control the diagnostic size.

### Artist-disjoint corpus
456 candidate song metadata records. Previously exposed first 100 songs and their artist families are development only. New artist families use deterministic 60/20/20 hash assignment; actual proportions vary. Default CI samples development only, round-robin by artist. Set SONG_SPLIT=validation or test and SONG_OFFSET to select batches separately; do not tune against test results. Normalized line hashes are stored for duplicate audit, but cross-run near-duplicate checks and human gold labels are still required. Catalog entries are candidates, not confirmed available lyrics. No raw lyrics are committed.

### Weak-supervision learning to rank
A seven-feature Korean-only listwise linear ranker learns from Tatoeba silver sense IDs, with deterministic lemma-disjoint train/validation/test splits. Regularization is chosen only on validation; test results are reported once per run. No Chinese reference text or lemma ID is a feature. Reports micro and macro-lemma accuracy and compares dictionary order and old Korean-only ranker. Weights are diagnostic artifacts, never activated in production without separate real-song semantic evaluation. Silver labels are not human-reviewed and the corpus is not lyrics.

### Offline neural semantic reranking
The separate post-deployment workflow compares frozen intfloat/multilingual-e5-small embeddings against the learned seven-feature ranker on the same lemma-disjoint validation and test rows. It resolves and records the exact model revision, uses Korean context and Korean dictionary definitions/examples only, and selects the rank-fusion weight on validation. No model training or neural downloads occur in the browser; no production enable flag is changed. This is a weak-label external sentence diagnostic, not human-rated song accuracy. New deploys queue rather than cancelling an in-progress quality run.

### Real lyric coverage improvements
Attested pronouns, numerals, bound nouns, adverbs, determiners and interjections now expose dictionary lemmas. Ambiguous Hanja can receive a Chinese dictionary meaning without ever being promoted to a confirmed Hanja spelling. Stale contextual dictionary annotations are not restored into changed lines. Real-song reports retain the historical coverage denominator and separately count missing reasons and gloss sources using DOM metadata; no lyric text is persisted. No previously hidden unverified MT is promoted.

### Lexical MT recovery and paired song KPI
Only morphology-attested single-syllable lexical items become eligible for word MT; predicates use the attested lemma. Existing contextual verification remains unchanged. Custom and grammatical annotations are excluded from cached MT restoration. Completion notices include unresolved coverage. Real-song reports now record raw source hashes and per-line counts for paired comparisons (`node benchmark/compare-song-runs.mjs old.json new.json`), which reports changed segmentation separately. Semantic workflow skips pre-feature deployment revisions instead of attempting missing scripts.

### Sense ranking v2 and candidate ceiling
An experimental discriminative ranker uses distinctive Chinese definition bigrams, Korean evidence and POS, with strong multi-character literal anchors and weaker single-character evidence. It ranks senses before choosing a display synonym. The existing 188-case benchmark compares baseline, old candidate and v2; reports label oracle ceiling, definition-only coverage and ranking errors separately. Existing expected strings are unchanged. V2 is used only when the existing strict release gate enables the candidate; no generated or definition-derived glosses are added. Oracle is keyword-based, not human accuracy; previously inspected unseen examples are now diagnostic, not a fresh blind test.

### Predicate-frame and cross-encoder experiments
The v2 benchmark additionally compares a bounded dictionary argument-frame bonus using explicit local JKO object markers, with no penalty for omitted objects and no evidence across earlier predicates or repeated target stems. This variant is diagnostic only. Offline multilingual MiniLM cross-encoder evaluates Korean context against each Korean definition and examples jointly; no Chinese gold in inputs. Mix weights chosen only on validation, results on the existing repeated diagnostic test split; no production enablement or claimed blind lyric accuracy. Model revision is recorded.
