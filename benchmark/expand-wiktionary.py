"""Read additional published Kaikki Korean dictionaries and retain source provenance.

Chinese-edition glosses must themselves be concise Chinese expressions, not
arbitrary substrings of definitions. English-edition entries contribute only
explicit Mandarin translation fields. No benchmark files are read here.
"""
import argparse
import hashlib
import json
import re
import urllib.request
from html.parser import HTMLParser
from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
from urllib.parse import urljoin, urlparse

spec = spec_from_file_location("base_extract", Path(__file__).with_name("extract-wiktionary.py"))
base = module_from_spec(spec)
spec.loader.exec_module(base)
SOURCES = {
    "en": "https://kaikki.org/dictionary/Korean/index.html",
    "zh-s": "https://kaikki.org/zhwiktionary/%E6%9C%9D%E9%B2%9C%E8%AF%AD/index.html",
    "zh-t": "https://kaikki.org/zhwiktionary/%E6%9C%9D%E9%AE%AE%E8%AA%9E/index.html",
}
class DownloadLink(HTMLParser):
    def __init__(self):
        super().__init__()
        self.href = None
        self.links = []
    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.href = dict(attrs).get("href")
    def handle_data(self, data):
        if self.href and data.strip() == "Download":
            self.links.append(self.href)
    def handle_endtag(self, tag):
        if tag == "a":
            self.href = None

def resolve_download(page, html):
    parser = DownloadLink()
    parser.feed(html)
    links = [urljoin(page, p) for p in parser.links]
    links = [p for p in links if urlparse(p).netloc == "kaikki.org" and urlparse(p).path.endswith(".jsonl")]
    if len(set(links)) != 1:
        raise ValueError("Could not resolve a unique published JSONL URL: " + page)
    return links[0]

def chinese_rows(entry):
    if entry.get("lang_code") != "ko" or entry.get("pos") not in base.POS:
        return []
    word = entry.get("word", "")
    if not isinstance(word, str) or not base.HEADWORD.fullmatch(word):
        return []
    rows = []
    for sense in entry.get("senses", []):
        if not isinstance(sense, dict):
            continue
        if set(sense.get("tags", [])) & {"archaic", "obsolete", "rare", "dialectal", "form-of", "alt-of"}:
            continue
        if sense.get("form_of") or sense.get("alt_of"):
            continue
        for gloss in sense.get("glosses", []):
            if not isinstance(gloss, str):
                continue
            # Only entire concise gloss or enumerated synonyms. Do not split
            # definitions into arbitrary substrings, or use examples.
            for label in re.split(r"[、，,；;／/]", gloss.strip().rstrip("。")):
                label = label.strip()
                if base.LABEL.fullmatch(label) and not re.search(r"的(?:一種|一种|意思|名稱|名称)|^(?:指|表示|形容|用於|用于)|(?:詞形|词形|變化形|变化形)$", label):
                    rows.append({"label": label, "pos": entry["pos"], "definition": gloss})
    return rows

def extract_source(name, page, path, words):
    with urllib.request.urlopen(page, timeout=30) as f:
        url = resolve_download(page, f.read().decode("utf-8"))
    digest = hashlib.sha256()
    count = 0
    found = set()
    with urllib.request.urlopen(url, timeout=90) as response:
        for line in response:
            digest.update(line)
            entry = json.loads(line)
            rows = base.extract_entry(entry) if name == "en" else chinese_rows(entry)
            if not rows:
                continue
            word = entry["word"]
            existing = words.setdefault(word, [])
            seen = {(r["label"], r["pos"], r["source"]) for r in existing}
            for row in rows:
                key = (row["label"], row["pos"], name)
                if key not in seen:
                    seen.add(key)
                    existing.append(dict(row, source=name))
                    count += 1
                    found.add(word)
    return {"source": name, "page": page, "download": url, "sha256": digest.hexdigest(), "headwords": len(found), "labels": count}

def main(output):
    words = {}
    reports = []
    for name, page in SOURCES.items():
        # Stage each edition separately so a broken download cannot leak a partial index.
        partial = {}
        try:
            report = extract_source(name, page, None, partial)
            if not report["labels"]:
                raise ValueError("No eligible labels")
            for word, rows in partial.items():
                words.setdefault(word, []).extend(rows)
            reports.append(report)
        except Exception as e:
            reports.append({"source": name, "error": str(e)})
    Path(output).parent.mkdir(parents=True, exist_ok=True)
    Path(output).write_text(json.dumps({"metadata": reports, "words": words}, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({"editions": reports, "headwords": len(words)}))
    if not words:
        raise SystemExit("All additional sources failed")

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("output")
    main(p.parse_args().output)
