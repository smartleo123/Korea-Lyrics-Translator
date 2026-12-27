"""New example sentences for verb, adjective and adverb roots. No model reads this panel."""
import json
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET
from collections import Counter
from hashlib import sha256
from pathlib import Path

root = Path('benchmark/results')
cache = Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'stdict'
normalize = lambda s: re.sub('[^가-힣]', '', unicodedata.normalize('NFKC', s))
excluded, seen = set(), set()
for stage in ['dev', 'test', 'fresh', 'final', 'browser', 'transfer', 'wiki',
              'reserve', 'wiki-reserve', 'challenge', 'wiki-challenge']:
    for row in json.loads((root / f'hanja-{stage}.json').read_bytes()):
        excluded.add(row['word'])
        seen.add(normalize(row['source']))
for suffix in ['', '-fresh', '-final', '-transfer', '-contrast']:
    for line in Path(f'benchmark/hanja-lines{suffix}.tsv').read_text().splitlines()[1:]:
        w, _, source = line.split('\t')
        excluded.add(w)
        seen.add(normalize(source))
for path in Path('public/krdict').glob('*/shards/core/*.json'):
    for group in json.loads(path.read_bytes()).values():
        for entry in group:
            for sense in entry.get('s', []):
                seen.update(map(normalize, sense.get('ex', [])))
for panel in ['cases', 'holdout', 'unseen']:
    for row in json.loads(Path(f'benchmark/sense-{panel}.json').read_bytes()):
        seen.add(normalize(row['source']))
starts = {'하다': '[하한할함해했합핸]', '되다': '[되된될됨돼됐됩]',
          '스럽다': '스러|스런|스럽|스레', '히': '히'}
checksum = sha256()
rows = []
for number in [*range(5000, 436579, 5000), 436578]:
    path = cache / f'{number:06d}.xml'
    checksum.update(path.read_bytes())
    for item in ET.parse(path).iterfind('item'):
        w = item.find('word_info')
        if w.findtext('word_unit') != '단어':
            continue
        lemma = re.sub(r'\d+$', '', w.findtext('word', '')).replace('-', '')
        ending = next((e for e in starts if lemma.endswith(e)), None)
        if not ending:
            continue
        word = lemma[:-len(ending)]
        if word in excluded or not re.fullmatch('[가-힣]{2,6}', word):
            continue
        kind = w.findtext('word_type')
        gold = ''
        if kind == '혼종어':
            pieces = [(p.findtext('language_type'), p.findtext('original_language'))
                      for p in w.findall('original_language_info')]
            if len(pieces) != 2 or pieces[0][0] != '한자' or pieces[1] != ('고유어', ending):
                continue
            gold = unicodedata.normalize('NFC', pieces[0][1] or '')
            if len(word) != len(gold) or not re.fullmatch('[㐀-鿿]+', gold):
                continue
        elif kind != '고유어':
            continue
        for entry in w.findall('pos_info'):
            pos = entry.findtext('pos')
            if pos not in ('동사', '형용사', '부사') or (pos == '부사') != (ending == '히'):
                continue
            for ex in entry.findall('comm_pattern_info/sense_info/example_info'):
                s = (ex.findtext('example') or '').strip()
                if (ex.find('source') is not None or len(s) > 85 or len(s.split()) < 3 or
                        s.count(word) != 1 or re.search('[㐀-鿿]', s) or normalize(s) in seen):
                    continue
                match = re.search(r'(?<![가-힣])'+word+'(?:'+starts[ending]+')', s)
                if not match:
                    continue
                seen.add(normalize(s))
                rows.append(dict(source=s, word=word, gold=gold, start=match.start(),
                                 id=item.findtext('target_code'), lemma=lemma, pos=pos))
                break
if checksum.hexdigest() != '18db8741d78dfb40fefee86c0d6c6192ebabc496dcb162065fde60c4fa21325e':
    raise ValueError('Unexpected XML snapshot')
rows.sort(key=lambda r: sha256(('roots:v1:' + r['id']).encode()).digest())
rows = list({r['word']: r for r in rows}.values())
for stage, panel in [('roots-dev', rows[:1000]), ('roots', rows[1000:5000])]:
    data = json.dumps(panel, ensure_ascii=False, separators=(',', ':')).encode()
    (root / f'hanja-{stage}.json').write_bytes(data)
    print(stage, len(panel), sha256(data).hexdigest(), Counter(bool(r['gold']) for r in panel))
