"""Embed the training pool with the pinned quantized model. No network or text logging."""
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

root = Path('benchmark/results')
model = Path('public/e5/761b726d')
options = ort.SessionOptions()
options.intra_op_num_threads = 1
session = ort.InferenceSession(str(model/'model_quantized.onnx'), options, providers=['CPUExecutionProvider'])
tokenizer = Tokenizer.from_file(str(model/'tokenizer.json'))
tokenizer.enable_truncation(max_length=96)
raw = (root/'e5-training.json').read_bytes()
texts = json.loads(raw)['texts']


def encode(text):
    ids = np.array([tokenizer.encode(text).ids], dtype=np.int64)
    state, = session.run(None, dict(input_ids=ids, attention_mask=np.ones_like(ids), token_type_ids=np.zeros_like(ids)))
    v = state[0].sum(axis=0)
    return v / np.linalg.norm(v)


with ThreadPoolExecutor(max_workers=4) as pool:
    features = np.array(list(pool.map(encode, texts)))
print(features.shape)
np.savez(root/'e5-training.npz', vectors=features, sha256=hashlib.sha256(raw).hexdigest())
