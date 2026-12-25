"""Package verified KRDICT data for on-demand reads from the Pages origin."""
import hashlib
import io
import json
import re
import sys
import tarfile
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen

REVISION = "01516acf2c5c9796e3ccfe2b89b1d75a7536b5a1"
SHA256 = "df1ef070e9ff01fa198cc6ff88c73be710df2447809edd34f98b4e17584063c0"
URL = f"https://codeload.github.com/basickorean/basickorean-vocab/tar.gz/{REVISION}"
out = Path("public/krdict") / REVISION
archive = Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else urlopen(URL, timeout=120).read()
if hashlib.sha256(archive).hexdigest() != SHA256:
    raise ValueError("Unexpected KRDICT archive SHA-256")

forms = defaultdict(set)
with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as tar:
    for member in tar:
        name = member.name.partition("/")[2]
        if name != "LICENSE" and not re.fullmatch(r"shards/(core|tr/zh)/[0-9a-f]+\.json", name):
            continue
        data = tar.extractfile(member).read()
        path = out / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        if name.startswith("shards/core/"):
            for lemma, entries in json.loads(data).items():
                for entry in entries:
                    if entry.get("p") in ("동사", "형용사"):
                        for surface in entry.get("fm", []):
                            if re.fullmatch("[가-힣]+", surface):
                                forms[surface].add(lemma)
shards = defaultdict(dict)
for surface, lemmas in sorted(forms.items()):
    shards[format(ord(surface[0]), "x")][surface] = sorted(lemmas)
(out / "forms").mkdir(exist_ok=True)
for key, index in shards.items():
    (out / "forms" / (key + ".json")).write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")))
print(f"Indexed {len(forms)} attested forms in {len(shards)} shards")

from build_origins import build as build_origins
build_origins(out, *sys.argv[2:])
