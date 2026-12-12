"""Train a small shared sense scorer on masked Korean dictionary examples.
Run from the repo root after node benchmark/example-validation.mjs --export-train.
For --usage, first run node benchmark/usage-export.mjs.
Only training and development rows are exported. No headwords, labels or
candidate positions are passed to the network as input features.
"""
import os
os.environ["OPENBLAS_NUM_THREADS"]="1"
os.environ["OMP_NUM_THREADS"]="1"
import argparse
import json
from collections import Counter
from pathlib import Path
import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument("--usage", action="store_true", help="train with three example positions and grammar features")
usage = parser.parse_args().usage
folder = Path("benchmark/results")
if usage:
    rows = json.loads((folder / "usage-training.json").read_text())
    epochs, output = 12, "rotation12.json"
else:
    data = json.loads((folder / "context-training.json").read_text())
    rows = data["rows"]
    epochs, output = 15, "net15.json"
assert {r["split"] for r in rows}=={"train","validation"}
train=[r for r in rows if r["split"]=="train"]
dev=[r for r in rows if r["split"]=="validation"]
assert not {r["lemma"] for r in train}&{r["lemma"] for r in dev}
print(len(train),len(dev))
frequency=Counter(r["lemma"] for r in train)
rng=np.random.default_rng(1127)
dims=[len(train[0]["features"][0]),16,8,1]
params=[]
for n,m in zip(dims,dims[1:]):
    params.extend([rng.normal(0,(2/(n+m))**.5,(n,m)),np.zeros(m)])

def pack(items):
    sizes=[len(r["features"]) for r in items]
    starts=np.cumsum([0]+sizes[:-1])
    y=np.array([r["y"] for r in items])
    w=np.array([1/max(frequency[r["lemma"]],1) for r in items])
    return np.vstack([r["features"] for r in items]),np.repeat(np.arange(len(items)),sizes),starts,y,w/w.sum()

def forward(x):
    a,b,c,d,e,f=params
    h=np.tanh(x@a+b)
    z=np.tanh(h@c+d)
    return h,z,(z@e+f).ravel()

X,groups,starts,gold,_=pack(dev)
base=np.array([r["base"] for r in dev])
baseline=np.hstack([row["old"] for row in dev]) if usage else X@np.array(data["weights"])
def check(score):
    pairs=np.array([np.argsort(-s,kind="stable")[:2] for s in np.split(score,starts[1:])])
    best,second=pairs.T
    diff=score[starts+best]-score[starts+second]
    for cut in (.7,.8,.9,1,1.1,1.2,1.3,1.5):
        result=np.where(diff>=cut,best,base)
        up=int(np.sum((result==gold)&(base!=gold)))
        down=int(np.sum((result!=gold)&(base==gold)))
        print(cut,up,down,int(np.sum(result==gold)),end=" | ")
    print()

def update(batch,t):
    x,owner,offsets,y,w=pack(batch)
    h,z,s=forward(x)
    p=np.exp(s-np.maximum.reduceat(s,offsets)[owner])
    p/=np.add.reduceat(p,offsets)[owner]
    p[offsets+y]-=1
    delta=(p*w[owner])[:,None]
    dz=(delta@params[4].T)*(1-z*z)
    dh=(dz@params[2].T)*(1-h*h)
    gradients=[x.T@dh,dh.sum(0),h.T@dz,dz.sum(0),z.T@delta,delta.sum(0)]
    for i,(p,g) in enumerate(zip(params,gradients)):
        g+=0.0008*p
        m[i]=.9*m[i]+.1*g
        v[i]=.999*v[i]+.001*g*g
        p-=.004*(m[i]/(1-.9**t))/(np.sqrt(v[i]/(1-.999**t))+1e-8)

m=[np.zeros_like(p) for p in params]
v=[np.zeros_like(p) for p in params]
t=0
check(baseline)
for epoch in range(1,epochs+1):
    order=rng.permutation(len(train))
    for start in range(0,len(train),256):
        t+=1
        update([train[i] for i in order[start:start+256]],t)
print("epoch",epochs)
check(forward(X)[2])
(folder / output).write_text(json.dumps([a.T.round(5).tolist() for a in params],separators=(',',':'))+'\n')
