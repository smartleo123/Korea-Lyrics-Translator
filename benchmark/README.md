# Korean → Traditional Chinese alignment A/B benchmark

[句型與同音詞比較](usage-results.md) · [跨行語境與同義詞評分](line-break-results.md) · [韓文語境、動詞與慣用語測試結果](korean-context-results.md)

Benchmark of **Gemini structured JSON**, **Gemini + LexiAlign**, and **local SimAlign** using *identical pre-tokenized Korean and Traditional Chinese sentences*. This is not a replacement translation service. The existing GitHub Pages app is unchanged.

## Dataset

- benchmark/dataset.json is versioned, includes original educational examples only, and has manually created toy gold alignment edges.
- Source/target are arrays of word or phrase units. sure and possible hold zero-based [sourceIndex,targetIndex] pairs. Possible edges are optional valid matches that do not count toward recall.
- schema.json describes the JSON format. All provider prompts exclude gold edges. Keep gold separate from generated predictions.
- Eight examples validate the pipeline; they **cannot prove which real model is best**. Expand with consented/licensed independently reviewed Korean↔Traditional Chinese examples before making accuracy claims.

## Metrics and fairness

Precision = predicted edges intersect (sure + possible) / predicted edges. Recall = predicted intersect sure / sure. F1 is harmonic mean. AER = 1 - ((predicted ∩ sure) + (predicted ∩ possible)) / (predicted count + sure count). Report micro and macro F1, source/target token coverage, elapsed time and failure count. Failed cases count as empty alignments, not as skipped cases. Dataset SHA256 accompanies results.

All arms receive the identical Chinese reference, not separately translated outputs. This tests **alignment conditional on translation**, not translation adequacy or correctness of Sino-Korean etymology. No song-specific rules appear in adapters.

## CI: free and offline

From repository root run:

    python3 -m unittest discover -s benchmark -p 'test_*.py' -v
    python3 benchmark/runner.py --validate-only

These are deterministic *contract tests* using a mocked adapter, **not mock model rankings**. alignment-benchmark.yml runs them on push/PR with no API credentials, downloads or fees.

## Optional real model runs

Use Python 3.11+, choose your Gemini model according to current Google free quota and availability; not all models/tier combinations are free. Store GEMINI_API_KEY in the shell environment (never commit it, or put it in frontend JavaScript).

    export GEMINI_API_KEY=YOUR_PRIVATE_KEY
    python3 benchmark/runner.py --provider gemini --output benchmark/results/gemini.json

For LexiAlign (uses LiteLLM with the exact same Gemini model; may consume API quota):

    pip install -r benchmark/requirements-lexialign.txt
    python3 benchmark/runner.py --provider gemini-lexialign --output benchmark/results/lexialign.json

For SimAlign (free to run locally, but downloads heavy PyTorch and pretrained model weights):

    pip install -r benchmark/requirements-simalign.txt
    python3 benchmark/runner.py --provider simalign --sim-model bert --output benchmark/results/simalign.json

For a full local comparison after installing both optional dependency groups:

    python3 benchmark/runner.py --provider all --output benchmark/results/all.json

Output writes JSON and a Markdown summary. Use --model, --sim-model, --delay and --timeout to record consistent conditions. Model randomness, service revisions, API quotas, CPU/GPU, and pretrained weights can influence real repeatability. Record model versions and rerun trials before product conclusions.

The opt-in GitHub Actions workflow_dispatch runs **live Gemini only** when explicitly selected and GEMINI_API_KEY exists as repository secret. CI never silently spends quota. Install LexiAlign and SimAlign locally for full A/B; their optional dependencies are deliberately excluded from the standard Pages deploy.

Repositories: https://github.com/borh-lab/lexi-align and https://github.com/cisnlp/simalign . Official Gemini API documentation: https://ai.google.dev/gemini-api/docs .

## Occurrence-local WSD experiment

The experimental ranker uses lexical morphemes in the target's local clause, downweights shared dictionary evidence, keeps strong existing Chinese anchors and abstains on unresolved repeated occurrences. All output labels remain attested dictionary labels. The existing production ranker and feature gate are unchanged. The 188-case report now includes paired changes and a 60-case live MyMemory diagnostic with gold lemma, where reference Chinese is **not** passed to either ranker; missing translations are reported and predictions use empty-context fallback. This reused set is not blind. Existing substring gold matching can misclassify equivalent glosses or accept argument words; do not alter it to claim an improvement. Real-song structural coverage remains separate from semantic accuracy. A fresh licensed human-reviewed lyric sense-ID test, with artist/song separation and actual translated context, is required before enabling the candidate. Candidate expansion beyond attested labels remains future work.

The real-song browser diagnostic also evaluates an occurrence-local ranker in shadow mode using actual rendered translations and at most three lexical target attempts per sampled line. It records counts, reasons, and disagreements only, not lyrics or translated excerpts. The artist-separated validation run is a structural and disagreement diagnostic; it does not establish semantic accuracy. Test artist groups remain unused. Run with SONG_SPLIT=validation SONG_LIMIT=12 SONG_LINES=4 to reproduce the validation subset.

## Dictionary evidence retention (production)

The dictionary picker now normalizes both the Chinese context and labels using the same converter and preserves distinct definitions when a label occurs more than once. Selected annotations keep their attested candidate list in memory (not persisted in localStorage). Editing a Chinese subtitle reranks that line locally without a new translation request, preserving user overrides and Hanja. The old picker remains only for paired benchmark comparison. No synonym gold answers or candidate labels are added; cross-source dictionary expansion is still unresolved. The repeated 188/60-case tests compare the previous and current production picker without changing accepted labels.

## Inflection evidence guard

Attested inflection recovery now requires the complete Chinese label in a single punctuation-delimited phrase, not an arbitrary shared character. Context uses the dictionary converter, and unresolved competing lemmas prevent an automatic decision. Existing grammar and custom annotations remain protected. This is a conservative production correctness fix; it may leave more ambiguous items unannotated. The original README is archived in [history.md](history.md) for historical reference only.

## Secondary dictionary experiment

A separate CI workflow extracts explicit Mandarin/Chinese translations from the Korean Wiktionary data distributed by [Kaikki](https://kaikki.org/kowiktionary/rawdata.html), using Wiktextract (Tatu Ylonen, LREC 2022). Wiktionary contributors retain attribution; data is CC BY-SA/GFDL per [source license](https://kaikki.org/kowiktionary/). The downloaded file's SHA-256 and extraction counts are recorded. The extractor does not read gold answers. Only explicit Korean headwords with supported lexical POS and concise Chinese translation fields are accepted; no generated glosses or Hanja inference. The index is temporary and not deployed or included in artifacts. A separate repeated 188-case keyword oracle measures candidate ceiling and paired ranking changes using the same original gold strings. It is not a blind or true-lyrics accuracy estimate. Until real data and independent review support it, no secondary labels enter production. The diagnostic is intentionally separate from Pages deployment.

Production also compares the best individual existing synonym against dictionary candidates, retains even single-label evidence for later edits, and does not fall through from a confirmed lemma to an unrelated surface homograph merely because the prior already won.

## Expanded Wiktionary editions

The secondary dictionary workflow compares Korean-edition explicit Chinese translations with English-edition explicit Chinese translations and Chinese-edition concise Korean headword glosses. Sources are discovered from the published Kaikki language pages and hashed per edition; partial failed downloads are discarded and errors reported. Unknown POS, inflected forms, examples and arbitrary extracted substrings of definitions are excluded. The experimental ranker requires a unique new literal label with compatible analyzed POS and protects exact primary anchors. Existing 188-case gold is unchanged, source-specific candidate ceilings and paired changes are reported separately. These editions share a Wiktionary ecosystem and are not independent human validation. No expanded source enters production or the deployment artifact. The 60-case live context benchmark additionally separates translated-only scores and explicitly marks incomplete live runs.

## Hardcode audit and expanded corpus

See [hardcode-audit.md](hardcode-audit.md). The 105 legacy seed entries are archived for historical analysis, not imported by production. A separate workflow requests up to 4,500 additional Tatoeba source sentences beyond the unchanged first 1,500, excludes normalized duplicate sentences and the headwords of the existing authored datasets plus the regenerated legacy silver set. Up to 1,500 silver cases are selected, actual counts depend on source coverage. Korean-only scores, per-lemma macro scores, and naive Wilson intervals are reported separately from reference-context scores. Existing training uses the original artifact; fresh data is not added to model training. The fresh job uses Garu fallback unless Kiwi is installed; compare like analyzer to like analyzer. Fresh is relative to this snapshot and known data, not a guarantee of unseen historical or human-reviewed examples. No gold answer strings are changed. Real-song structural validation is distinct from WSD accuracy.

## Local Korean-only learned ranker

The expanded corpus workflow additionally trains a generic listwise ranking model using the original legacy corpus training split. The new feature variant adds occurrence-local, distinctive Korean definition/example overlap, local root coverage, explicit object corroboration, and local target availability. No gold Chinese context or lemma identifier enters features. Regularization and per-lemma balancing are selected on the legacy validation split only; both variants are evaluated by dictionary sense ID on the same legacy test and fresh lemma-disjoint corpus, with paired improvements/regressions. Fresh rows never participate in training or selection. The fresh artifact contains aggregate results only. The model is experimental and not deployed; a reused weak-label corpus is not independent human-reviewed lyric accuracy. Existing reference-keyword metrics remain unchanged.

## Boundary-aware production matching and conservative model correction

Chinese literal matches and bigrams cannot cross punctuation or newline boundaries. The previous dictionary picker remains available for paired 188-case reporting; no expected labels changed. KRDICT requests can fall back from jsDelivr to raw GitHub at the exact same pinned revision for Chinese and core shards only, within the original shared timeout. Custom test sources do not get a mirror. The hybrid experiment compares Korean-only heuristic and learned models on identical dictionary sense IDs (shared heuristic labels use deterministic first matching ID). Two models must agree with positive margin; a validation-only threshold, including no-op, is selected before evaluating legacy test and previously exposed fresh corpus. No model is enabled in production. This is a repeated weak-label diagnostic, not new blind human validation.

## 發布驗收與資料更新

`python3 scripts/build-krdict.py` 驗證固定版本的 KRDICT 壓縮檔 SHA-256，複製中文與韓文分片，並從動詞、形容詞的收錄活用形重建索引。網站按首音節下載所需分片，衍生索引沿用國立國語院 CC BY-SA 2.0 KR，部署目錄附有來源授權。更新詞典時應一起更新來源版本、雜湊及瀏覽器的分片路徑。

執行 Pages 工作流程可重現完整驗收。Kiwi 與 Garu 使用相同的 178 題。接著依序執行 `node benchmark/sense.mjs`、`node benchmark/annotation.mjs`、`node benchmark/release-gate.mjs`。基準檔記錄重複曝光的測資雜湊，以及 e8b2f68 答對的題目 ID。任何一題退步、詞典漏載或原文保留失敗均阻擋發布。每次發布的 release-quality artifact 包含逐題退步、錯誤分類、Wilson 區間與配對檢定。這組數據僅描述既有診斷題。真實歌詞詞義準確率仍需獨立人工審核。

外部服務、弱標籤模型和連續歌詞片段的研究測試可手動執行 Optional live corpus diagnostics。回退時，還原對應的程式與資料版本後推回 main，重新通過同一套發布驗收。

人工盲測使用 `node benchmark/blind-evaluation.mjs gold.json predictions.json development.json`。三個檔案皆為 JSON 陣列。先凍結模型預測，再由獨立審核者提供金標。每筆金標需要唯一的出現位置 `id`、`artistGroup`、`songId`、`lemma`、來源 `source`、授權 `license`、審核者 `reviewer`、`review: "human-adjudicated"` 及 `senseId`（固定版本 KRDICT 詞條 ID 加上從 1 起算的義項序號，以連字號連接）。預測提供相同位置 ID 與義項 ID，漏答照計。開發曝光清單提供歌手群組、歌曲及詞根三欄，應包含所有訓練與調校資料。評分會拒絕任一欄重疊及重複 ID，輸出三份輸入的 SHA-256。審核身份、授權與曝光清單完整性仍需資料提供者確認。

## 韓文例句留出驗證

執行 `node benchmark/example-validation.mjs` 會從固定的 KRDICT 分片取每個合格義項的最後一句，加入 `--first` 則改取第一句。先排除 188 題已曝光的詞根、首選標籤無法唯一指向義項的詞條、相同測試句橫跨義項的詞條。每個詞根至少需有兩個各含兩個例句的義項。對同一詞根的所有候選義項一起移除測試句和正規化後的重複句，再比對剩餘例句與釋義。兩種抽樣共用詞根，各自報告結果。

這項診斷給定原形，不供應中文譯文，以唯一中文標籤所屬的義項 ID 評分。語料來自詞典本身，不能推算歌曲翻譯準確率。發布要求兩種抽樣各淨增加至少 1,000 題，改對數至少為改錯數的五倍。結果存於 release-quality。一般中文譯文診斷另用 188 題檢查，保留 e8b2f68 已正確的個案及命中數下限。

### 韓文例句排序與第二詞典

執行 `node benchmark/example-validation.mjs --refit` 可重訓並比對正式版 102 個權重。排除固定 188 題的詞根後，依 splitLemma 分組。只用 train 組各義項的末例訓練，按詞根平衡權重，特徵只計算韓文詞形、鄰詞與定義的重疊。一般句子使用 144 項特徵的新模型。先前的混合模型保留用於交叉檢查與詞典比喻義判斷。少於三個韓文詞、句首述詞或跨行片段採線性模型，分差門檻 0.90。已有中文支持時保留原判。`--first` 改用首例評估。兩次的 heldOut 欄位只統計 test 詞根，測試句會從各候選例句移除。兩組題目共用詞根，不能相加當成獨立測試。此指標已提供原形，測量詞典義項辨識，無法直接估計整首歌詞的正確率。

依序執行 secondary-dictionary 工作流程的 extract-wiktionary.py、expand-wiktionary.py，再執行 `node scripts/compact-wiktionary.mjs`。韓文及中文維基詞典資料經 Kaikki 整理，來源、雜湊與 CC BY-SA 4.0 授權記錄在 src/wiktionary.json。上游資料會更新，重建前請核對版本。補充詞義限相同詞性、繁中譯文連續吻合且唯一的候選，保留已有明確支持的多字主詞義。

新模型重建方式與完整流程比較見 [句型與同音詞比較](usage-results.md)。舊模型、段落評估、比喻義與誤判統計見 [段落與比喻測試](stanza-results.md)。建置詞典後執行 `node scripts/build-topics.mjs` 以產生網站和評估共用的索引。

### 語境詞義與整體流程

- 執行 `node scripts/build-gloss-links.mjs` 從本機 KRDICT 分片重建 src/gloss-links.json。資料來自韓國國立國語院韓國語基礎詞典（basickorean-vocab，CC BY-SA 2.0 KR），保留來源版本。程式從韓文定義、複合詞、中文同義詞與反覆出現的釋義片段整理搭配，未讀取評分答案。
- `KRDICT-context` 和 `Wiktionary-context` 表示由詞典及整句譯文推定的用法。動詞搭配只取相鄰名詞，重複的動詞不跨位置借用線索。漢字候選保留在詞彙詳情。中文斷詞由 Intl.Segmenter 提供，缺少此功能時只使用其他證據。
- `node benchmark/pipeline-coverage.mjs` 會用 Kiwi、漢字詞典、活用還原、韓中詞典和題目提供的中文譯文跑完 188 句。按韓文詞根的位置核對輸出，另列無法唯一定位的題目。這項診斷與給定原形的 sense.mjs 分開計分，均不包含即時整句機譯品質。固定題目已多次用於開發，不是盲測。
- 詞典首例與末例驗證不使用中文譯文。排序模型會比較助詞格位、去除助詞後的近似詞幹與相鄰音節，短句須有定義佐證。這些特徵只用於排序，不改寫韓文原文或查詢原形。

## 陌生語料驗證

[完整結果、限制與重跑方法](independent-results.md)涵蓋 NTREX 多語新聞、Tatoeba 短句，以及按詞彙位置計分的歌詞風格對照題。

### Grammar and segmentation regressions

Run `node benchmark/grammar-panel.mjs` with the same packaged Kiwi model,
Hanja map, semantic assets and KRDICT shards as the pipeline benchmark.
The 19 authored Korean lines check 30 displayed targets without Chinese
subtitles. Each source must survive reconstruction exactly. A missing target
includes changes to the expected span. This diagnostic checks for an accepted
substring and does not grade every gloss or certify etymology.

| Diagnostic | e3328b0 | Updated |
| --- | ---: | ---: |
| Grammar targets | 11/30 | 30/30 |
| Grammar targets with no matching visible span or label | 3 | 0 |
| Existing contrast panel, Korean only | 40/60 | 42/60 |
| Existing contrast panel, reference subtitle | 54/60 | 56/60 |
| Contrast targets with no visible label | 2 | 0 |
| Pipeline with reference subtitle | 179/188 | 179/188 |

The contrast scores above use standard selection. Optional E5 selection
reached 44/60 and 57/60 respectively on this revision. The contrast panel
was inspected during development, including the prefix and multiword name
errors. These are regression checks, not blind estimates for unseen songs.
The Kiwi alternative analysis is limited to close candidates and retains
surrounding tokens. Names and titles without quotation marks remain ambiguous.

### Predicate and metaphor comparison with 0ee2bfd

Run `node benchmark/lyric-contrasts.mjs --e5` and
`node benchmark/figurative.mjs --e5` after preparing the pinned assets.
The latter uses the same hidden examples, offsets and unique Chinese label
ownership in both modes. The encoder receives Korean dictionary data and the
query, never the correct sense IDs. Its output file compares the standard,
cosine-only and tuned modes within the current revision. For a version-to-version
comparison, run this evaluator on each revision with identical assets.

| Displayed targets | 0ee2bfd | Updated |
| --- | ---: | ---: |
| Korean contrast sentences | 42/60 | 45/60 |
| Korean contrast sentences with optional E5 | 44/60 | 46/60 |
| Reference subtitles with optional E5 | 57/60 | 57/60 |
| Figurative, standard | 25/53 | 26/53 |
| Literal, standard | 38/53 | 38/53 |
| Figurative, E5 | 32/53 | 34/53 |
| Literal, E5 | 40/53 | 41/53 |

These diagnostics have been inspected during development. The Korean contrasts
are authored examples. The paired figurative and literal examples come from
KRDICT and may still resemble other examples for the same headword. Scores
measure the selected target only. They cannot establish accuracy on new songs.

## 漢字原字第三版

與 [第二版 2b1a810](https://github.com/smartleo123/Korea-Lyrics-Translator/commit/2b1a810012bc3e9e69096149dcb6298b1e56ac5f) 比較。兩版共用 Kiwi 切詞和韓文上下文，不提供中文提示，不啟用 E5。每句指定一個目標，原字、順序及位置都吻合才算答對。精確率的分母是所有有輸出的目標，召回率的分母是應標的目標。部分標出也算錯。

| 新測資 | 正確數 | 精確率 | 召回率 | F1 |
|---|---:|---:|---:|---:|
| 辭典兩組合計 9,000 句 | 4,187 → 4,667 | 96.52% → 97.53% | 72.18% → 80.45% | 82.59% → 88.17% |
| 名詞 5,000 句 | 2,907 → 2,982 | 98.31% → 98.25% | 79.02% → 81.05% | 87.61% → 88.83% |
| 其中雙音節名詞 2,141 句 | 1,111 → 1,185 | 97.03% → 97.05% | 63.96% → 68.22% | 77.10% → 80.12% |
| 動詞、形容詞及副詞詞根 4,000 句 | 1,280 → 1,685 | 92.69% → 96.29% | 60.32% → 79.41% | 73.08% → 87.04% |
| 其中雙音節詞根 2,303 句 | 927 → 1,295 | 90.97% → 95.57% | 54.59% → 76.27% | 68.24% → 84.83% |
| 自編歌詞風短句 72 句 | 41 → 41 | 97.62% → 97.62% | 83.67% → 83.67% | 90.11% → 90.11% |
| 韓文百科 2,131 句 | 268 → 275 | 68.89% → 68.58% | 12.58% → 12.90% | 21.27% → 21.72% |

- 名詞應標 3,679 個，多答對 75 個，沒有原本答對後來答錯的目標。漏標 733 → 655，錯字 28 → 31，部分標出維持 11，非漢字詞誤標維持 11。整組精確率略降。
- 詞根應標 2,122 個，415 個由錯轉對，10 個由對轉錯。漏標 758 → 394，錯字 78 → 42，部分標出 6 → 1。1,878 個固有詞中，誤標從 17 增至 22。後續應優先處理固有詞和同音詞根。
- 自編短句的 49 個漢字詞仍錯 1 個、漏 7 個，23 個非漢字詞均未誤標。句子全新，64 個不同目標詞中有 53 個也出現在其他組。這組未經獨立人工審訂，不能推估實際歌曲的準確率。
- 百科取自第二版所述韓文維基百科的第 2 分片，移除括號與原字後再測。只有正例，包含外國人名、地名、歷史用字等，無法衡量固有詞誤標。多答對 8 個、失去 1 個，錯字從 110 增至 115，仍有 1,730 個未標。

### 如何避免重複測試

辭典與百科三組共 11,131 句。這些目標詞與正規化句子互不重疊，也排除了前九組大樣本、四組舊短句和另用於開發的 1,000 個詞根。辭典例句與產品所用的部分詞目及釋義同源，檢驗的是新情境，詞典可能已經收錄正解。所有測試例句只供離線評估，網站建置不讀取這些面板。下次評估需另取新樣本。

### 標註邏輯

- 依完整原形與詞性建立 39,177 筆索引鍵，包含多解與不標記錄。辨識 하다、되다、스럽다、히 的部分變化，即使形態分析器合併或拆開詞根也能核對。只在詞根上顯示漢字，保留韓文詞尾。新版索引約 14.4 MB，gzip 後約 5.3 MB。
- 依據相鄰名詞構成的已收錄複合詞、釋義和搭配區分同音詞。例如列車語境中的 기적 與 기차 有明確關聯，可以標出「汽笛」。同一行重複出現的同音詞避免共用整行線索。保留使用者的修正。
- 每次部署檢查三組固定短句。原 80 句至少答對 43 個且沒有錯標。第二版 76 句提高至至少答對 42 個且沒有錯標。新增 72 句至少答對 41 個，容許至多 1 個錯誤，非漢字詞不得誤標。

### 重現第三版

準備第二版與第三版兩份已建置的工作目錄，第二版放在相鄰的 `../v2`，使用該版本的原字檔。先依下節步驟產生舊面板至 wiki-reserve，再於第三版目錄執行下列命令。測資由程式核對雜湊。

```sh
python3 benchmark/prepare-hanja.py --challenge
python3 benchmark/prepare-wiki.py /path/to/train-00002-of-00003.parquet --challenge
python3 benchmark/prepare-predicates.py
python3 benchmark/audit-hanja-panels.py
for panel in challenge wiki-challenge roots lines-contrast
do
  node benchmark/hanja.mjs --"$panel" --baseline=../v2
done
```

瀏覽器對照沿用下節的預覽設定，第二版使用 4189，第三版使用 4188。執行 `node benchmark/hanja-browser.mjs --challenge` 和 `node benchmark/hanja-browser.mjs --roots`，各取排序後前 750 句，在 Chromium 本機模式核對原文及實際顯示的原字。樣本已包含於上表。

## 漢字原字第二版

對照組為 [aacb8e0](https://github.com/smartleo123/Korea-Lyrics-Translator/commit/aacb8e0fec7cb110c48eb847046f3febd9fb9c98)。同一批 Kiwi 詞形和選義結果，分別交給兩個版本的原字判斷與顯示函式。每題只評目標位置，檢查 NFC 後的原字與起訖位置。部分正確仍算錯。精確率是標出的目標中有多少整詞正確，召回率是應標目標中有多少整詞正確。無中文提示，未啟用 E5。

第一輪測過之後，根據百科語境的錯例調整專名判斷，第二輪重新保留不同例句與詞目，再固定程式評估。下表兩輪均使用發布版本，**第二輪是最後留出的測試**。雙音節、三音節以上與六個分詞以內的列為第二輪辭典組的子集。

| 測資 | 整詞正確 | 精確率 | 召回率 | F1 |
|---|---:|---:|---:|---:|
| 第一輪辭典 5,000 句 | 2,471 → 2,881 | 96.71% → 97.69% | 64.91% → 75.68% | 77.68% → 85.29% |
| 第二輪辭典 5,000 句 | 2,439 → 2,797 | 96.52% → 97.97% | 66.24% → 75.96% | 78.56% → 85.57% |
| 其中雙音節 2,303 句 | 988 → 1,116 | 95.00% → 96.21% | 53.26% → 60.16% | 68.26% → 74.03% |
| 其中三音節以上 2,633 句 | 1,435 → 1,665 | 97.89% → 99.46% | 79.63% → 92.40% | 87.82% → 95.80% |
| 其中六個空白分詞以內 2,905 句 | 1,421 → 1,615 | 96.93% → 98.24% | 67.38% → 76.58% | 79.50% → 86.06% |
| 另寫的歌詞風短句 76 句 | 40 → 41 | 97.56% → 97.62% | 83.33% → 85.42% | 89.89% → 91.11% |

第一輪應標 3,807 個，430 題由錯轉對，20 題由對轉錯。錯字 68 → 52，部分標出 8 → 8，漏標 1,260 → 866。1,193 個固有詞與外來語中誤標 8 → 8。

第二輪應標 3,682 個，381 題由錯轉對，23 題由對轉錯。錯字 69 → 41，部分標出 7 → 6，漏標 1,167 → 838。1,318 個固有詞與外來語中誤標 12 → 11。

短句組是自行編寫、未經第三方審訂的對照情境，48 個漢字詞中新版錯 1 個、漏 6 個，28 個非漢字詞未誤標。這組只淨增 1 題，尚不能推估真實歌曲的表現。

辭典組從全部 88 份 XML 取樣，排除前五個辭典面板與三組舊短句的目標詞和正規化句子，第二輪再排除第一輪與新短句，每個詞目僅取一題。產品使用的韓中綜合辭典與這組例句都源自國立國語院。產品只讀該資料的詞目和釋義表，不讀評測 XML。這是新詞目和新情境的測試，其中一部分答案已有詞典收錄。

### 跨來源檢查

以 [Wikimedia 韓文維基百科 20231101.ko](https://huggingface.co/datasets/wikimedia/wikipedia/tree/b04c8d1ceb2f5cd4588862100d08de323dccfbaa/20231101.ko) 的第 0 及第 1 分片各取 3,000 篇不同文章。每篇只取一個「韓文（原字）助詞」目標，移除括號與原字，排除其他含漢字的句子，排除前述已使用的詞目。這是自動擷取的正例，包含歷史用語、外國專名和異體字，讀音和原字不一定逐字對應。精確率只計已標出的正例，無法估計非漢字詞誤標率。文章取自維基百科貢獻者，測試用副本只在本機產生，不隨網站或程式庫散布。

| 測資 | 整詞正確 | 精確率 | 召回率 | F1 |
|---|---:|---:|---:|---:|
| 第一輪百科 | 494 → 545 | 78.29% → 79.10% | 16.47% → 18.17% | 27.21% → 29.55% |
| 第二輪百科 | 351 → 420 | 70.48% → 73.17% | 11.70% → 14.00% | 20.07% → 23.50% |

百科的專名與罕見詞仍有大量漏標。一般詞常用度在多個專名相鄰時容易選錯，第二輪要求更多上下文，對長專名或帶地點助詞的地名另核對兩份詞表。

### 瀏覽器核對

使用第二輪辭典組固定排序的前 1,500 句，每 50 句一批，句間加空行。用 Chromium 開啟本機正式建置，開啟本機模式並停用瀏覽器翻譯，逐行還原原文檢查文字和位置，直接讀取紅字與〔原字〕。這是同一份資料的畫面測試，樣本數不可重複加總。

1,121 個應標目標中，整詞正確 733 → 844，精確率 96.96% → 98.25%，召回率 65.39% → 75.29%，F1 78.10% → 85.25%。379 個非漢字詞中兩版各誤標 2 個。

### 變更及限制

- 補入標準國語大辭典名詞，將單一完整原字、非漢字或無法對齊、同音多解分開。新增索引含 113,398 個單一完整寫法，部分與舊詞表重疊。22,153 個多解詞目保留不同釋義間可區分的線索。使用附近韓文詞、複合詞詞根與專科分類，避免把一般詞一律解為專業用語。
- 從韓國語基礎詞典的兩詞短語抽取 55,881 個相鄰搭配，依位置和助詞選義。例如「빨간 사과」與「사과를 받아」可在同一行選到不同原字。人工修正優先。新版原字檔約 12.4 MB，gzip 約 4.6 MB，慢速連線可能退回基本詞典。
- 優先改善雙音節歧義和專名辨識。已用於開發的舊資料僅作回歸檢查。部署時原有 80 句提高到至少 43 個漢字詞正確且零誤標，新增 76 句至少 41 個正確、錯誤不超過 1 個、非漢字詞零誤標。下次評估泛化能力需另取新樣本。

### 重跑對照

準備本版與舊版兩份工作目錄，各自依 Pages 流程建置資產，舊版放在相鄰的 `../v1`。依下方舊版重現步驟先產生 dev、test、fresh、final 面板。接著執行以下命令。四個大面板均限離線測試，內容不打包到網站。

```sh
python3 benchmark/prepare-hanja.py --browser
python3 benchmark/prepare-hanja.py --transfer
python3 -m pip install pyarrow
python3 benchmark/prepare-wiki.py /path/to/train-00000-of-00003.parquet
python3 benchmark/prepare-hanja.py --reserve
python3 benchmark/prepare-wiki.py /path/to/train-00001-of-00003.parquet --reserve
for panel in transfer wiki reserve wiki-reserve lines-transfer
do
  node benchmark/hanja.mjs --"$panel" --baseline=../v1
done
```

瀏覽器對照須先在兩份工作目錄執行 `npm run build`，以 `npm run preview -- --host 127.0.0.1 --port 4189 --strictPort` 提供舊版、新版使用 4188。在新版目錄執行 `node benchmark/hanja-browser.mjs --reserve`。面板雜湊鎖在評測程式中。未提供 `--baseline` 時保留初代評測的原字功能導入前基準。


## 韓文原字驗證（2026-12-26）

以下為初版歷史數據，可在 aacb8e0 重現。

以 `4fa50cd` 的紅色顯示規則作對照。兩邊共用同一次 Kiwi 分析、活用還原、韓中詞典和選義結果。每句獨立處理，不輸入中文提示、不啟用 E5，計分時只傳入原文和形態分析，目標位置與答案留在計分器。新版本透過網頁共用的 `presentation` 讀取使用者看得到的原字。中文意譯、自訂詞表、未標紅的候選都不計入命中。

每題只評一個已定位的詞。位置和全詞原字經 NFC 正規化後均須相同。只對一部分也算錯。精確率分母是有標紅的目標數，召回率分母是應有漢字的目標數，兩者分子都是整詞正確數。固有詞及外來語被標紅會扣精確率。未命中的漢字詞會扣召回率。

### 三輪驗證

每輪保留新的詞目與例句。下表統一重跑最終版本。前兩輪已用來檢查取捨，第三輪是調整主要規則後才開封的獨立驗證。後續依原有瀏覽器測試修正詞義覆蓋問題，再重跑三輪。第一輪另外有 1,200 句開發資料，未列入表中。開發時先擴充原字，再區分同形動詞與形容詞，最後收緊缺少上下文的罕見同音詞。

| 測資 | 整詞正確 | 精確率 | 召回率 | F1 |
|---|---:|---:|---:|---:|
| 第一輪 3,000 句 | 814 → 1,334 | 66.23% → 95.49% | 36.13% → 59.21% | 46.75% → 73.10% |
| 第二輪 3,000 句 | 774 → 1,396 | 61.77% → 94.58% | 33.49% → 60.41% | 43.43% → 73.73% |
| 第三輪 3,000 句 | 826 → 1,422 | 65.04% → 95.31% | 37.01% → 63.71% | 47.17% → 76.37% |
| 第一組自寫短句 80 句 | 28 → 40 | 96.55% → 100% | 51.85% → 74.07% | 67.47% → 85.11% |
| 第二組自寫短句 80 句 | 26 → 39 | 92.86% → 90.70% | 47.27% → 70.91% | 62.65% → 79.59% |
| 第三組自寫短句 80 句 | 32 → 44 | 94.12% → 93.62% | 59.26% → 81.48% | 72.73% → 87.13% |

第三輪包含 2,907 種目標詞。2,232 個漢字詞中有 1,422 個完全正確、47 個有錯字、6 個不完整、757 個未標。另有 768 個非漢字詞，誤標從 14 增至 17。逐題比對新增 775 題正確，另有 179 題原本答對而新版未命中。原始 HanjaHanja 詞表未收錄完整詞目的 867 個漢字詞中，整詞正確從 9 增至 454。三個音節以上的 950 個漢字詞中，整詞正確從 298 增至 760。

短句是另外編寫與標記的測試，包含同音詞、助詞、活用、混合文字和非漢字對照，並非實際歌曲抽樣或第三方審訂。第三組有 54 個漢字目標，新版標出 47 個，其中 44 個正確，錯誤從 2 增至 3。各組樣本小，不能用詞典精確率推估歌曲準確率。後續應優先檢驗非漢字詞誤標與短句多義詞，新增資料另鎖雜湊，不把已看過的面板當新測資。

### 重現

先依 Pages 流程建置 HanjaHanja、KRDICT、主題、向量、Kiwi 與形態品質檔，再從專案根目錄依序執行以下命令。各面板輸出至 `benchmark/results/hanja-*-metrics.json`。每次部署都會重跑第一組短句，至少 40 題整詞正確且不可誤標。其餘面板可離線快取原始 XML 後重跑。

```sh
python3 benchmark/prepare-hanja.py
python3 benchmark/prepare-hanja.py --fresh
python3 benchmark/prepare-hanja.py --final
for panel in dev test fresh final lines lines-fresh lines-final
do
  node benchmark/hanja.mjs --"$panel"
done
```

測試例句取自[國立國語院標準國語大辭典 XML 快照](https://github.com/spellcheck-ko/korean-dict-nikl/tree/42c0d01889f34536e9cf94fe57f62bd2055b1bde/stdict)。各批分別每四檔取一檔，排除有出處、含漢字、目標位置不唯一及與已載入 KRDICT 例句或指定舊題正規化後重複的例句。只取原語可完整對齊的漢字名詞及固有詞、外來語名詞。第一批依詞目雜湊拆開開發與驗證，後續批次排除先前入選詞目與例句，再依固定雜湊排序。原始 XML 與面板內容都核對 SHA-256。網站不包含這些 XML 或評測例句。

這是新例句和跨面板的新詞目測試。產品詞典可收錄這些詞，原有 HanjaHanja 亦使用部分同源詞表。資料抽樣偏向辭典詞目，沒有依實際歌詞詞頻加權。原字異體即使可通用，若 NFC 後仍不同也算錯。測試無法衡量目標位置以外的標註或整句翻譯。
