"""Find previously unused Korean sentences with direct links to other languages.
Writes local data only. Never commit Tatoeba sentence text or author data.
"""
import csv, hashlib, io, json, re, tarfile, unicodedata
from pathlib import Path
from collections import defaultdict
out=Path('benchmark/results')
def rows(name):
    with tarfile.open(out/(name+'.tar.bz2'),'r:bz2') as archive:
        member=next(m for m in archive if m.isfile())
        yield from csv.reader(io.TextIOWrapper(archive.extractfile(member),encoding='utf8'),delimiter='\t', quoting=csv.QUOTE_NONE)
def norm(s):
    return re.sub('[^가-힣a-z0-9]','',unicodedata.normalize('NFKC',s).lower())
seen=set()
for name in ['tatoeba-pairs','tatoeba-fresh-pairs']:
    for pair in json.loads((out/(name+'.json')).read_text()): seen.add(norm(pair['source']))
for name in ['sense-cases','sense-unseen','sense-holdout']:
    for pair in json.loads(Path('benchmark/'+name+'.json').read_text()):seen.add(norm(pair['source']))
ko={}
for row in rows('sentences'):
    if len(row)!=3: continue
    i,l,s=row
    if l=='kor' and 5<=len(s)<=55 and norm(s) not in seen and re.search('[가-힣]',s):ko[i]=s
print('ko',len(ko),flush=True)
links=defaultdict(set)
for row in rows('links'):
    if len(row)!=2:continue
    a,b=row
    if a in ko:links[a].add(b)
    if b in ko:links[b].add(a)
wanted=set().union(*(ids for ids in links.values() if len(ids)>1))
print('linked',len(wanted),flush=True)
codes={'eng':'en','jpn':'ja','fra':'fr','spa':'es','rus':'ru'}
foreign={}
for row in rows('sentences'):
    if len(row)==3 and row[0] in wanted and row[1] in codes:foreign[row[0]]=(codes[row[1]],row[2])
result=[]
for i in sorted(links,key=lambda x:hashlib.sha256(x.encode()).hexdigest()):
    if norm(ko[i]) in seen:continue
    translations={}
    for j in sorted(links[i]):
        if j not in foreign:continue
        code,text=foreign[j]
        translations.setdefault(code,text)
    if len(translations)<2:continue
    seen.add(norm(ko[i]))
    result.append(dict(id=i,ko=ko[i],**translations))
print('short multilingual',len(result))
(out/'short-panel.json').write_text(json.dumps(result,ensure_ascii=False))
