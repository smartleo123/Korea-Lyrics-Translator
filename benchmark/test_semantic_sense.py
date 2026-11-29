import unittest
from semantic_sense import split_lemma, normalized_ranks, metrics

class SemanticTests(unittest.TestCase):
    def test_ties(self):
        self.assertEqual(normalized_ranks([1,1,3]),[0,0,1])
    def test_split(self):
        self.assertEqual(split_lemma("눈"),split_lemma("눈"))
    def test_comparison(self):
        rows=[{"lemma":"x","expectedId":"b","features":[{"id":"a"},{"id":"b"}],"lexicalScores":[1,0],"semanticScores":[0,1]}]
        self.assertEqual(metrics(rows,0)["passed"],0)
        self.assertEqual(metrics(rows,1)["passed"],1)

if __name__=="__main__":
    unittest.main()
