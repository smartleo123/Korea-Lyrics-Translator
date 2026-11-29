"""Offline cross-encoder comparison; no gold Chinese provided to model."""
import json
import os
from pathlib import Path
from semantic_sense import split_lemma, metrics

ROOT=Path("benchmark/results")
MODEL="cross-encoder/mmarco-mMiniLMv2-L12-H384-v1"

def candidate_pairs(rows):
    pairs=[]
    for r in rows:
        query=r["lemma"]+" | "+r["source"]
        for c in r["features"]:
            passage=r["lemma"]+" | "+c["koreanDefinition"]+" | "+" ".join(c.get("koreanExamples",[])[:3])
            pairs.append((query,passage))
    return pairs

def main():
    import torch
    from huggingface_hub import HfApi
    from transformers import AutoTokenizer,AutoModelForSequenceClassification
    torch.set_num_threads(min(4,os.cpu_count() or 1))
    raw=json.loads((ROOT/"external-sense.json").read_text())
    learned=json.loads((ROOT/"learned-sense.json").read_text())
    rows=[r for r in raw["rows"] if len(r.get("features",[]))>1 and any(c["id"]==r["expectedId"] for c in r["features"])]
    validation=[r for r in rows if split_lemma(r["lemma"])=="validation"]
    test=[r for r in rows if split_lemma(r["lemma"])=="test"]
    if min(len(validation),len(test))<20:raise RuntimeError("Insufficient held-out rows")
    rev=HfApi().model_info(MODEL).sha
    if not rev:raise RuntimeError("Missing model revision")
    tokenizer=AutoTokenizer.from_pretrained(MODEL,revision=rev,trust_remote_code=False)
    model=AutoModelForSequenceClassification.from_pretrained(MODEL,revision=rev,trust_remote_code=False,use_safetensors=True).eval()
    pairs=candidate_pairs(validation+test)
    scores=[]
    with torch.inference_mode():
        for i in range(0,len(pairs),16):
            batch=pairs[i:i+16]
            enc=tokenizer([x[0] for x in batch],[x[1] for x in batch],padding=True,truncation=True,max_length=192,return_tensors="pt")
            logits=model(**enc).logits
            if logits.shape[-1]!=1:raise RuntimeError("Unexpected model output shape")
            scores.extend(logits.squeeze(-1).tolist())
    offset=0
    for r in validation+test:
        n=len(r["features"])
        r["semanticScores"]=scores[offset:offset+n];offset+=n
        r["lexicalScores"]=[sum(a*b for a,b in zip(c["features"],learned["weights"])) for c in r["features"]]
    trials=[{"alpha":a,"validation":metrics(validation,a)} for a in (0,.25,.5,.75,1)]
    best=max(trials,key=lambda t:(t["validation"]["passed"],-t["alpha"]))
    report={"model":MODEL,"revision":rev,"metric":"weak-label sense-ID recovery; repeated diagnostic split, not blind lyrics accuracy","validation":best["validation"],"test":metrics(test,best["alpha"]),"selectedAlpha":best["alpha"],"trials":trials,"enabled":False}
    (ROOT/"cross-encoder-sense.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print(json.dumps(report,ensure_ascii=False))

if __name__=="__main__":main()
