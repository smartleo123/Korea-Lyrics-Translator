"""Fit a residual projection on frozen E5 outputs using within-lemma negatives."""
import json
import hashlib
from pathlib import Path

import numpy as np
from scipy.optimize import minimize

root = Path('benchmark/results')
raw = (root/'e5-training.json').read_bytes()
data = json.loads(raw)
with np.load(root/'e5-training.npz') as saved:
    if saved['sha256'].item() != hashlib.sha256(raw).hexdigest():
        raise ValueError('Stale embeddings. Run benchmark/embed-training.py again.')
    vectors = saved['vectors']
assert vectors.shape == (len(data['texts']), 384) and np.isfinite(vectors).all()
rows = data['rows']
sizes = np.array([len(r['passages']) for r in rows])
starts = np.cumsum(sizes) - sizes
gold = starts + np.array([r['target'] for r in rows])
pids = [i for r in rows for i in r['passages']]
queries = vectors[[r['query'] for r in rows]]
q = queries.repeat(sizes, axis=0)
p = vectors[pids]
lex = np.array([v for r in rows for v in r['lexical']], dtype=np.float32)
# Subtract the mean query before learning a per-channel residual scale.
# A separate bias vector learns a correction for passage-only effects.
mean = queries.mean(axis=0)
base = (q*p).sum(axis=1, keepdims=True)
channels = (q-mean)*p
dim = p.shape[1]
identity = np.repeat(np.arange(len(sizes)), sizes)


def fit(name, scale, bias, cues):
    features = np.column_stack([100*base, scale*channels, bias*p, cues*lex])
    # Center within a candidate set for numerical stability.
    features -= features[starts][identity]
    penalty = 1e-3
    def objective(w):
        scores = features @ w.astype(np.float32)
        scores -= np.maximum.reduceat(scores, starts)[identity]
        ex = np.exp(scores)
        sums = np.add.reduceat(ex, starts)
        loss = (np.log(sums)-scores[gold]).mean(dtype=np.float64) + .5*penalty*(w @ w)
        residual = ex/sums[identity]
        residual[gold] -= 1
        return loss, features.T @ residual / len(rows) + penalty*w
    result = minimize(objective, np.zeros(features.shape[1]), method='L-BFGS-B', jac=True,
                      options=dict(maxiter=140, ftol=1e-9))
    if not result.success:
        raise RuntimeError(result.message)
    w = result.x
    # Fold the centering, residual and global temperature into one affine map.
    delta = scale*w[1:dim+1]
    weights = dict(scale=(100*w[0]+delta).round(5).tolist(),
                   bias=(bias*w[dim+1:2*dim+1]-mean*delta).round(6).tolist(),
                   lexical=(cues*w[2*dim+1:]).round(6).tolist())
    print(name, 'loss', result.fun, 'iterations', result.nit, 'temperature', 100*w[0], flush=True)
    (root/(name+'.json')).write_text(json.dumps(weights, separators=(',', ':'), allow_nan=False)+'\n')


fit('project', 80, 1.5, 0)
fit('joint', 80, 1.5, 1)
fit('calibrated', 0, 0, 1)
