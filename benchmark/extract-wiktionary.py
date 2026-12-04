"""Extract explicit Mandarin/Chinese translations of Korean Wiktionary headwords.

No benchmark labels or gold references enter this extraction. Keep this dataset
separate from KRDICT; do not infer Hanja or merge licensing/provenance.
"""
import argparse
import gzip
import hashlib
import json
import re
from collections import defaultdict
from pathlib import Path

SOURCE = "https://kaikki.org/kowiktionary/raw-wiktextract-data.jsonl.gz"
# Only explicit Chinese translations, not Sino-Korean etymology, examples,
# Chinese glosses of unrelated entries, or machine-translated definitions.
CHINESE = {"zh", "cmn"}
POS = {"noun", "verb", "adj", "adv", "pron", "num", "det", "intj"}
LABEL = re.compile(r"[\u3400-\u9fff]{1,16}\Z")
HEADWORD = re.compile(r"[가-힣]{1,32}\Z")

def extract_entry(entry):
    word = entry.get("word", "")
    if entry.get("lang_code") != "ko" or not isinstance(word, str) or not HEADWORD.fullmatch(word):
        return []
    if entry.get("pos") not in POS:
        return []
    groups = [(entry.get("translations", []), "")]
    for sense in entry.get("senses", []):
        if isinstance(sense, dict):
            groups.append((sense.get("translations", []), " ".join(x for x in sense.get("glosses", []) if isinstance(x, str))))
    out = []
    for translations, gloss in groups:
        for tr in translations or []:
            if not isinstance(tr, dict) or tr.get("lang_code", tr.get("code")) not in CHINESE:
                continue
            label = tr.get("word", "")
            if not isinstance(label, str) or not LABEL.fullmatch(label):
                continue
            tags = tr.get("tags", [])
            if any(tag in tags for tag in ("obsolete", "archaic", "rare", "dialectal")):
                continue
            definition = tr.get("sense", "") or gloss
            out.append({"label": label, "pos": entry["pos"], "definition": definition if isinstance(definition, str) else ""})
    return out

def build(path, output):
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(chunk)
    data = defaultdict(list)
    seen = defaultdict(set)
    entries = 0
    with gzip.open(path, "rt", encoding="utf-8") as f:
        for line in f:
            entry = json.loads(line)
            rows = extract_entry(entry)
            if not rows:
                continue
            entries += 1
            word = entry["word"]
            for row in rows:
                key = (row["label"], row["pos"], row["definition"])
                if key not in seen[word]:
                    seen[word].add(key)
                    data[word].append(row)
    if not data:
        raise ValueError("No eligible Korean-Chinese translations; inspect upstream schema")
    report = {"source": SOURCE, "sha256": digest.hexdigest(), "license": "Wiktionary CC BY-SA/GFDL", "entries": entries, "headwords": len(data), "labels": sum(len(x) for x in data.values())}
    Path(output).parent.mkdir(parents=True, exist_ok=True)
    Path(output).write_text(json.dumps({"metadata": report, "words": data}, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(report))

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("input")
    p.add_argument("output")
    args = p.parse_args()
    build(args.input, args.output)
