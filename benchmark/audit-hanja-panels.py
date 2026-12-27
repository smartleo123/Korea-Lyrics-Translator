"""Check separation across Hanja benchmarks without printing any source sentences."""
import csv
import json
from pathlib import Path
import re
import unicodedata


def normalized(sentence):
    return re.sub('[^가-힣]', '', unicodedata.normalize('NFKC', sentence))


base = Path('benchmark')
words, sentences = set(), set()


def check(name, rows, expected=None, require_new_words=True):
    targets = {r['word'] for r in rows}
    sources = {normalized(r['source']) for r in rows}
    reused = len(words & targets)
    duplicates = len(sentences & sources)
    print(name, len(rows), 'reused headwords', reused, 'reused lines', duplicates)
    if expected is not None:
        if duplicates or len(rows) != expected or len(sources) != expected:
            raise ValueError(f'{name}: panel size or sentence overlap')
        if require_new_words and (reused or len(targets) != expected):
            raise ValueError(f'{name}: repeated headwords')
    words.update(targets)
    sentences.update(sources)


def panel(name):
    return json.loads((base / 'results' / f'hanja-{name}.json').read_bytes())


def lines(suffix):
    with (base / f'hanja-lines{suffix}.tsv').open() as f:
        return list(csv.DictReader(f, delimiter='\t'))


for name in ['dev', 'test', 'fresh', 'final', 'browser', 'transfer', 'wiki', 'reserve', 'wiki-reserve']:
    check(name, panel(name))
for suffix in ['', '-fresh', '-final', '-transfer']:
    check('lines' + suffix, lines(suffix))
for name, size in [('challenge', 5000), ('wiki-challenge', 2131), ('roots-dev', 1000), ('roots', 4000)]:
    check(name, panel(name), size)
check('lines-contrast', lines('-contrast'), 72, require_new_words=False)
