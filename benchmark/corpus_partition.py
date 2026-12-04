"""Deterministic corpus partition preserving the legacy 1500-pair sample."""
import unicodedata

def normalize_source(text):
    return "".join(c for c in unicodedata.normalize("NFKC", text).casefold() if c.isalnum())

def partition_pairs(pairs, legacy_limit=1500, fresh_limit=4500):
    legacy = []
    fresh = []
    seen_exact = set()
    seen_normalized = set()
    for _, pair in sorted(pairs.items()):
        source = pair["source"]
        if source in seen_exact:
            continue
        seen_exact.add(source)
        normalized = normalize_source(source)
        if len(legacy) < legacy_limit:
            legacy.append(pair)
            seen_normalized.add(normalized)
        elif normalized and normalized not in seen_normalized:
            fresh.append(pair)
            seen_normalized.add(normalized)
            if len(fresh) >= fresh_limit:
                break
    return legacy, fresh
