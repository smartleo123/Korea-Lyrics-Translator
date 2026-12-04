import unittest
from corpus_partition import partition_pairs, normalize_source

class CorpusPartitionTests(unittest.TestCase):
    def test_exact_and_normalized_overlap_excluded(self):
        rows = {str(i): {"source": s} for i, s in enumerate(["안녕!", "안녕!", "안 녕", "좋은 날", "좋은 날!", "하늘"])}
        old, new = partition_pairs(rows, 1, 3)
        self.assertEqual([r["source"] for r in old], ["안녕!"])
        self.assertEqual([r["source"] for r in new], ["좋은 날", "하늘"])
    def test_legacy_keeps_original_order_and_exact_unique_policy(self):
        rows = {"b":{"source":"가 나"}, "a":{"source":"가나"}, "c":{"source":"다라"}}
        old, new = partition_pairs(rows, 2, 4)
        self.assertEqual([r["source"] for r in old], ["가나", "가 나"])
        self.assertEqual([r["source"] for r in new], ["다라"])
