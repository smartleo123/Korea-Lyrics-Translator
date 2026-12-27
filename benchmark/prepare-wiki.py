"""Independent positive-only audit of parenthesized Korean Wikipedia spellings.
Local evaluation only. Requires pyarrow and a pinned 20231101.ko shard.
"""
from hashlib import sha256
from pathlib import Path
import json
import re
import sys
import unicodedata
import pyarrow.parquet as pq

path = Path(sys.argv[1])
reserve = '--reserve' in sys.argv
challenge = '--challenge' in sys.argv
expected = ('5e16f59e25871042fcd2bb1ca8540085e02a4a88177df95447aefe9420e2be64' if challenge else
            '60795ca350aec5c6813651e181c8e506a1c1b1461d56575b54c25632ed28dd14' if reserve
            else '28ff69a402878eba3be42dfd187f37876b917b72eb9b05896ed7469fa681bb03')
if sha256(path.read_bytes()).hexdigest() != expected:
    raise ValueError("Wrong Korean Wikipedia snapshot")
root = Path("benchmark/results")
normalize = lambda s: re.sub('[^가-힣]', '', unicodedata.normalize('NFKC', s))
seen = set()
excluded = set()
previous = ['dev', 'test', 'fresh', 'final', 'browser', 'transfer']
if reserve or challenge:
    previous.extend(['wiki', 'reserve'])
if challenge:
    previous.extend(['wiki-reserve', 'challenge'])
for key in previous:
    for row in json.loads((root / f'hanja-{key}.json').read_bytes()):
        seen.add(normalize(row['source']))
        excluded.add(row['word'])
for suffix in ['', '-fresh', '-final', '-transfer']:
    file = Path(f'benchmark/hanja-lines{suffix}.tsv')
    for line in file.read_text().splitlines()[1:]:
        w, _, source = line.split('\t')
        seen.add(normalize(source))
        excluded.add(w)
marker = re.compile(r'(?<![가-힣])([가-힣]{2,6}) *\(([㐀-鿿豈-﫿]{2,6})\)(?:은|는|이|가|을|를|과|와|의|에|도|만|으로|로|에서|까지|처럼|에는|에도|부터)(?![가-힣])')
rows = []
boundary = re.compile(r'[.?!\n]')
for batch in pq.ParquetFile(path).iter_batches(batch_size=1024):
    for article in batch.to_pylist():
        text = article['text']
        if '(' not in text:
            continue
        for m in marker.finditer(text):
            word, gold = m.groups()
            if word in excluded or len(word) != len(gold) or word in article['title']:
                continue
            left = boundary.split(text[max(0, m.start()-130):m.start()])[-1].strip(' \t')
            right = boundary.split(text[m.end(2)+1:m.end(2)+131])[0].rstrip()
            if not left or not re.search('[가-힣]', left):
                continue
            source = left + ' ' + word + right
            if (len(source) > 100 or source.count(word) != 1 or len(source.split()) < 4
                    or not re.fullmatch(r'[가-힣0-9 ,·“”‘’]+', source)):
                continue
            key = normalize(source)
            if key in seen:
                continue
            seen.add(key)
            excluded.add(word)
            rows.append(dict(word=word, gold=unicodedata.normalize("NFC", gold), source=source,
                             start=len(left)+1, id=article['id']))
            break
rows.sort(key=lambda row: sha256(row['word'].encode()).digest())
data = json.dumps(rows[:3000], ensure_ascii=False, separators=(',', ':')).encode()
name = 'wiki-challenge' if challenge else 'wiki-reserve' if reserve else 'wiki'
(root / f'hanja-{name}.json').write_bytes(data)
print(len(rows), len(rows[:3000]), sha256(data).hexdigest())
