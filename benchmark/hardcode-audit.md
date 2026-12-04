# Hardcode audit

This audit distinguishes lexical data from control-flow exceptions. Counts are
source entries, not necessarily unique lemmas or verified translations.

| Location | Finding | Decision |
|---|---|---|
| src/main.js | 105 seed surface / Hanja / loan entries | Removed from production; archived as benchmark/legacy-seed.json |
| src/glossary.js | 247 common lexical entries | Retained as fallbacks, not truth or evaluation gold |
| src/glossary.js | 77 legacy lyric surfaces and 6 Hanja cue groups | Not imported by main; investigate other consumers before deletion |
| src/grammar-gloss.js | 14 targeted grammatical forms | Retain POS/syntactic safeguards, review with independent examples |
| src/engine.js | 7 postposition glosses | Retain language rules; test exceptions |
| src/song-search.js | artist aliases | Search metadata only; no semantic evaluation role |
| src/korean-sense.js, src/occurrence-sense.js | manually chosen weights / thresholds | Experimental; require paired held-out evaluation before enabling |

Removing seeds can reduce coverage temporarily. This is intentional: a fixed
surface annotation is not evidence of etymology or meaning. Do not edit expected
test answers to mask a regression. Compare real-song source coverage and
dictionary-source counts with previous runs. A future review should replace the
common fallback glossary with licensed, versioned source data and measure
performance with/without it. Existing tests, sample lyrics, UI strings,
API endpoints, pinned dependency revisions and syntax constants are not
automatically harmful hardcodes.

The scan inspected the listed production modules; it is not a proof that every
possible special case in the repository has been found.
