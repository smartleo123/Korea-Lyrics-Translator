import bz2,csv,hashlib,json,urllib.request
from pathlib import Path
base="https://downloads.tatoeba.org/exports/"
out=Path("benchmark/results");out.mkdir(parents=True,exist_ok=True)
def get(name):
 p=out/name
 with urllib.request.urlopen(base+name,timeout=90) as r,p.open("wb") as f:
  import shutil
  shutil.copyfileobj(r,f)
 return p
# Per-language detailed exports preserve author and sentence identifiers.
sent=get("sentences.tar.bz2")
import tarfile
def rows(p):
 with tarfile.open(p,"r:bz2") as t:
  member=next(m for m in t if m.isfile())
  import io
  yield from csv.reader(io.TextIOWrapper(t.extractfile(member),encoding="utf-8"),delimiter="\t")
ko={};zh={}
for row in rows(sent):
 if len(row)!=3:continue
 i,l,s=row
 if l=="kor" and 5<=len(s)<=100:ko[i]=s
 elif l=="cmn" and 2<=len(s)<=120:zh[i]=s
links=get("links.tar.bz2")
pairs={}
for row in rows(links):
 if len(row)!=2:continue
 a,b=row
 if a in zh and b in ko:a,b=b,a
 if a in ko and b in zh:
  key=hashlib.sha256((a+":"+b).encode()).hexdigest()
  pairs[key]={"id":"tatoeba-"+a+"-"+b,"source":ko[a],"reference":zh[b],"sourceId":a,"referenceId":b}
# Stable hash ordering; at most one translation per Korean source.
seen=set();result=[]
for k,p in sorted(pairs.items()):
 if p["source"] in seen:continue
 seen.add(p["source"]);result.append(p)
 if len(result)>=1500:break
if len(result)<500:raise RuntimeError("Insufficient external sentence pairs")
(out/"tatoeba-pairs.json").write_text(json.dumps(result,ensure_ascii=False),encoding="utf-8")
print(json.dumps({"externalPairs":len(result),"source":"Tatoeba direct links","license":"CC BY 2.0 FR","snapshotSHA256":hashlib.file_digest(sent.open("rb"),"sha256").hexdigest()}))
