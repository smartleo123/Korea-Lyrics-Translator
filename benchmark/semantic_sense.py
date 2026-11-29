"""Frozen multilingual E5 + learned lexical reranking, offline only.

Gold Chinese references and expected IDs are excluded from all model inputs.
The test split is never used to select the mixing weight.
"""
import hashlib
import json
import os
from collections import defaultdict
from pathlib import Path

MODEL = "intfloat/multilingual-e5-small"
ROOT = Path("benchmark/results")

def split_lemma(lemma):
    b = int(hashlib.sha256(("sense-rank-v1:" + lemma).encode()).hexdigest()[:8], 16) % 100
    return "train" if b < 60 else "validation" if b < 80 else "test"

def normalized_ranks(scores):
    # Equal evidence receives equal rank; never break ties by gold label.
    n = max(1, len(scores) - 1)
    return [sum(y < x for y in scores) / n for x in scores]

def metrics(rows, alpha):
    by_lemma = defaultdict(list)
    hit = first = learned = semantic = 0
    for r in rows:
        c = r["features"]
        lex, sem = r["lexicalScores"], r["semanticScores"]
        a, b = normalized_ranks(lex), normalized_ranks(sem)
        winner = max(range(len(c)), key=lambda i: (1-alpha)*a[i] + alpha*b[i])
        gold = r["expectedId"]
        correct = c[winner]["id"] == gold
        hit += correct
        first += c[0]["id"] == gold
        learned += c[max(range(len(c)), key=lambda i:lex[i])]["id"] == gold
        semantic += c[max(range(len(c)), key=lambda i:sem[i])]["id"] == gold
        by_lemma[r["lemma"]].append(correct)
    return {"total": len(rows), "passed": hit, "dictionaryFirst": first,
            "learnedOnly": learned, "semanticOnly": semantic,
            "uniqueLemmas":len(by_lemma),
            "macroLemma":sum(sum(v)/len(v) for v in by_lemma.values())/len(by_lemma) if by_lemma else None}

def main():
    import numpy as np
    import torch
    from huggingface_hub import HfApi
    from sentence_transformers import SentenceTransformer
    torch.set_num_threads(min(4, os.cpu_count() or 1))
    raw = json.loads((ROOT/"external-sense.json").read_text())
    learned = json.loads((ROOT/"learned-sense.json").read_text())
    weights = learned["weights"]
    rows = [r for r in raw["rows"] if len(r.get("features",[]))>1 and any(c["id"]==r["expectedId"] for c in r["features"])]
    if any("koreanDefinition" not in c for r in rows for c in r["features"]):
        raise RuntimeError("Candidate definitions absent; regenerate external artifact with current code")
    groups = {k:[r for r in rows if split_lemma(r["lemma"])==k] for k in ("train","validation","test")}
    if min(len(groups["validation"]),len(groups["test"]))<20:
        raise RuntimeError("Insufficient disjoint evaluation rows")
    revision = HfApi().model_info(MODEL).sha
    if not revision:
        raise RuntimeError("Cannot resolve model revision")
    model=SentenceTransformer(MODEL,revision=revision,device="cpu",trust_remote_code=False)
    model.max_seq_length=128
    # Compare the same held-out cases; no training or gold references fed to E5.
    eval_rows=groups["validation"]+groups["test"]
    queries=["query: "+r["lemma"]+" | "+r["source"] for r in eval_rows]
    passages=[]
    per_row=[]
    for r in eval_rows:
        ids=[]
        for c in r["features"]:
            text="passage: "+r["lemma"]+" | "+c["koreanDefinition"]+" | "+" ".join(c.get("koreanExamples",[])[:3])
            ids.append(len(passages))
            passages.append(text)
        per_row.append(ids)
    unique=list(dict.fromkeys(passages))
    lookup={p:i for i,p in enumerate(unique)}
    q=model.encode(queries,batch_size=32,normalize_embeddings=True,show_progress_bar=False)
    p=model.encode(unique,batch_size=32,normalize_embeddings=True,show_progress_bar=False)
    for i,r in enumerate(eval_rows):
        r["semanticScores"]=[float(np.dot(q[i],p[lookup[passages[j]]])) for j in per_row[i]]
        r["lexicalScores"]=[sum(a*b for a,b in zip(c["features"],weights)) for c in r["features"]]
    trials=[{"alpha":a,"validation":metrics(groups["validation"],a)} for a in (0,.25,.5,.75,1)]
    # Conservative tie break: prefer less added model influence.
    best=max(trials,key=lambda t:(t["validation"]["passed"],-t["alpha"]))
    report={"metric":"weak-label sense-ID accuracy, not real lyric human accuracy",
            "model":MODEL,"revision":revision,"trainCount":len(groups["train"]),
            "selectedAlpha":best["alpha"],"validation":best["validation"],
            "test":metrics(groups["test"],best["alpha"]),"trials":trials,
            "enabled":False,"reason":"offline diagnostic; real-song semantic validation required"}
    (ROOT/"semantic-sense.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print(json.dumps(report,ensure_ascii=False))

if __name__=="__main__":
    main()
