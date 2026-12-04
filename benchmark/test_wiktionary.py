import unittest
from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
spec = spec_from_file_location("wiktionary", Path(__file__).with_name("extract-wiktionary.py"))
m = module_from_spec(spec)
spec.loader.exec_module(m)

class WiktionaryTests(unittest.TestCase):
    def test_only_explicit_mandarin(self):
        entry = {"word": "눈", "lang_code": "ko", "pos": "noun", "translations": [
            {"lang_code": "zh", "word": "眼睛"},
            {"code": "cmn", "word": "雪"},
            {"lang_code": "ja", "word": "雪"},
            {"lang_code": "zh", "word": "雪 (snow)"},
            {"lang_code": "zh", "word": "古語", "tags": ["archaic"]}],
            "etymology_texts": ["眼"], "senses": [{"glosses": ["視覺"]}]}
        self.assertEqual([r["label"] for r in m.extract_entry(entry)], ["眼睛", "雪"])
    def test_sense_nested_translation_and_wrong_language(self):
        entry = {"word": "눈", "lang_code": "ko", "pos": "noun", "senses": [{"glosses": ["눈"], "translations": [{"lang_code": "zh", "word": "眼睛"}]}]}
        self.assertEqual(m.extract_entry(entry)[0]["definition"], "눈")
        self.assertEqual(m.extract_entry(dict(entry, lang_code="ja")), [])
    def test_no_grammar_or_generated_labels(self):
        self.assertEqual(m.extract_entry({"word": "눈", "lang_code": "ko", "pos": "particle", "translations": [{"lang_code": "zh", "word": "雪"}]}), [])
        self.assertEqual(m.extract_entry({"word": "눈", "lang_code": "ko", "pos": "noun", "senses": [{"glosses": ["雪"]}]}), [])
