"""Prepare held-out example panels. The standard dictionary also supplies lexical data in v2."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen
import json
import re
import sys
import time
import unicodedata
import xml.etree.ElementTree as ET

REVISION = "42c0d01889f34536e9cf94fe57f62bd2055b1bde"
ROOT = Path("benchmark/results")
CACHE = Path(next((arg for arg in sys.argv[1:] if not arg.startswith("--")), ROOT / "stdict"))
ROOT.mkdir(exist_ok=True)
CACHE.mkdir(parents=True, exist_ok=True)
digest = lambda s: sha256(s.encode()).hexdigest()
normalize = lambda s: re.sub('[^가-힣]', '', unicodedata.normalize('NFKC', s))
seen = set()
for path in Path("public/krdict").glob("*/shards/core/*.json"):
    for groups in json.loads(path.read_bytes()).values():
        for entry in groups:
            for sense in entry.get("s", []):
                seen.update(map(normalize, sense.get("ex", [])))
for panel in ["cases","holdout","unseen"]:
    for row in json.loads(Path(f"benchmark/sense-{panel}.json").read_bytes()):
        seen.add(normalize(row["source"]))
for row in Path("benchmark/lyric-contrasts.tsv").read_text().splitlines()[1:]:
    seen.add(normalize(row.split("\t")[1]))
ending = r"(?:들)?(?:은|는|이|가|을|를|과|와|의|에|도|만|으로|로|에서|에게|까지|처럼|에는|에서만|에도|부터|이다|였다|이었다)?(?![가-힣])"
stages = ["fresh", "final", "browser", "transfer", "reserve", "challenge"]
followup = next((k for k in stages if "--" + k in sys.argv), None)
pools = {followup: []} if followup else {"dev": [], "test": []}
excluded = set()
if followup:
    for key in ["dev", "test"] + stages[:stages.index(followup)]:
        for row in json.loads((ROOT / f"hanja-{key}.json").read_bytes()):
            excluded.add(row["word"])
            seen.add(normalize(row["source"]))
    if followup in ("reserve", "challenge"):
        for row in json.loads((ROOT / "hanja-wiki.json").read_bytes()):
            excluded.add(row["word"])
            seen.add(normalize(row["source"]))
    if followup == "challenge":
        for row in json.loads((ROOT / "hanja-wiki-reserve.json").read_bytes()):
            excluded.add(row["word"])
            seen.add(normalize(row["source"]))
    examples = Path("benchmark/hanja-lines.tsv").read_text().splitlines()[1:]
    if followup in ("browser", "transfer", "reserve", "challenge"):
        examples += Path("benchmark/hanja-lines-final.tsv").read_text().splitlines()[1:]
    if followup != "fresh":
        examples += Path("benchmark/hanja-lines-fresh.tsv").read_text().splitlines()[1:]
    if followup in ("reserve", "challenge"):
        examples += Path("benchmark/hanja-lines-transfer.tsv").read_text().splitlines()[1:]
    for line in examples:
        word, _, sentence = line.split("\t")
        excluded.add(word)
        seen.add(normalize(sentence))
checksum = sha256()
first = {None: 5000, "fresh": 10000, "final": 15000, "browser": 20000, "transfer": 5000, "reserve": 5000, "challenge": 5000}
numbers = list(range(first[followup], 436579, 5000 if followup in ("transfer", "reserve", "challenge") else 20000))
if followup in ("browser", "transfer", "reserve", "challenge"):
    numbers.append(436578)
for number in numbers:
    name = f"{number:06d}.xml"
    path = CACHE / name
    if not path.exists():
        url = f"https://raw.githubusercontent.com/spellcheck-ko/korean-dict-nikl/{REVISION}/stdict/{name}"
        for attempt in range(4):
            try:
                with urlopen(url, timeout=90) as response:
                    path.write_bytes(response.read())
                break
            except OSError:
                if attempt == 3:
                    raise
                time.sleep(2 ** attempt)
    checksum.update(path.read_bytes())
    for item in ET.parse(path).iterfind("item"):
        w = item.find("word_info")
        if w.findtext("word_unit") != "단어":
            continue
        word = re.sub(r"\d+$", "", w.findtext("word","")).replace("-", "")
        if word in excluded or not re.fullmatch("[가-힣]{1,6}", word):
            continue
        kind = w.findtext("word_type")
        if kind not in ("고유어","한자어","외래어"):
            continue
        gold = ""
        if kind == "한자어":
            gold = unicodedata.normalize("NFC", "".join(n.text or "" for n in w.findall("original_language_info/original_language")))
            if len(gold)!=len(word) or not re.fullmatch("[㐀-鿿]+", gold):
                continue
        for ex in w.findall("pos_info[pos='명사']/comm_pattern_info/sense_info/example_info"):
            source = (ex.findtext("example") or "").strip()
            if followup == "browser" and len(source.split()) > 6:
                continue
            if ex.find("source") is not None or len(source)>85 or len(source.split())<3 or re.search("[㐀-鿿]",source):
                continue
            matches = list(re.finditer(r"(?<![가-힣])"+word+ending,source))
            if len(matches)!=1 or source.count(word)!=1:
                continue
            key = normalize(source)
            if not key or key in seen:
                continue
            seen.add(key)
            split = "dev" if int(digest("origin:v1:"+word)[:8],16)%3==0 else "test"
            pools[followup or split].append(dict(source=source,word=word,gold=gold,start=matches[0].start(),id=item.findtext("target_code")))
            break
expected = ('18db8741d78dfb40fefee86c0d6c6192ebabc496dcb162065fde60c4fa21325e' if followup in ('transfer', 'reserve', 'challenge') else
            'd70be43a6abc1361a5965e62bbdbfb38e36cd05b1683952ce13fc7338ac62be4' if followup == 'browser' else
            '33e442b427a2930507ce9d0605bfa7b305f63e4afd0627357f39be05cbf19d2b' if followup == 'final' else
            '7785421fb99f1c2c3741c17052705755e8c51e8d9aee1b2b79f0ab47f854733b' if followup else
            '1da384f2a18c2b168799ec17191b67cca79b9150fcce66d73cc321dd6233a6ce')
if checksum.hexdigest() != expected:
    raise ValueError('Unexpected XML snapshot')
for split, rows in pools.items():
    rows.sort(key=lambda r:digest("panel:v1:"+r["id"]))
    if split in ("transfer", "browser", "reserve", "challenge"):
        rows = list({r["word"]: r for r in rows}.values())
    rows = rows[:{"dev": 1200, "transfer": 5000, "reserve": 5000, "challenge": 5000}.get(split, 3000)]
    data=json.dumps(rows,ensure_ascii=False,separators=(",",":"))
    (ROOT/f"hanja-{split}.json").write_text(data)
    print(split,len(rows),len(set(r["word"] for r in rows)),digest(data),Counter(bool(r["gold"]) for r in rows))
