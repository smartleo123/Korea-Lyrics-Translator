"""Fit Korean distributional embeddings and export unit vectors as signed bytes."""
import base64
from collections import Counter
import json
import sys

import numpy as np
from scipy.sparse import csr_matrix


def train(docs, dim=96):
    counts = Counter(w for doc in docs for w in doc)
    vocab = sorted(w for w, count in counts.items() if 3 <= count <= 1200)
    index = {word: i for i, word in enumerate(vocab)}
    rows, cols = zip(*((i, index[w]) for i, doc in enumerate(docs) for w in doc if w in index))
    x = csr_matrix((np.ones(len(rows)), (rows, cols)), shape=(len(docs), len(index)))
    co = (x.T @ x).tocsr()
    co.setdiag(0)
    co.eliminate_zeros()
    # Positive pointwise mutual information with context distribution smoothing.
    freq = np.asarray(co.sum(axis=1)).ravel()
    context = freq ** 0.75
    r = np.repeat(np.arange(len(index)), np.diff(co.indptr))
    co.data = np.maximum(0, np.log(co.data * context.sum() / (freq[r] * context[co.indices])))
    co.eliminate_zeros()
    # Randomized truncated SVD with oversampling, U * sqrt(S).
    rng = np.random.default_rng(1978)
    y = co @ rng.standard_normal((len(index), dim + 32))
    for _ in range(4):
        q, _ = np.linalg.qr(y)
        y = co @ (co.T @ q)
    q, _ = np.linalg.qr(y)
    b = co.T @ q
    values, rotation = np.linalg.eigh(b.T @ b)
    vectors = (q @ rotation[:, -dim:]) * values[-dim:] ** 0.25
    norms = np.linalg.norm(vectors, axis=1)
    keep = norms > 1e-8
    words = [w for w, ok in zip(vocab, keep) if ok]
    unit = vectors[keep] / norms[keep, None]
    data = np.rint(127 * unit).astype(np.int8).tobytes()
    return dict(words=words, dim=dim, data=base64.b64encode(data).decode('ascii'))


if __name__ == '__main__':
    model = train(json.load(sys.stdin))
    print(len(model['words']), 'Korean vectors of dimension', model['dim'])
    with open(sys.argv[2], 'w', encoding='utf8') as out:
        json.dump(dict(revision=sys.argv[1], **model), out, ensure_ascii=False, separators=(',', ':'))
