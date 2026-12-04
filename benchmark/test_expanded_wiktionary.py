import unittest
from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
spec = spec_from_file_location("multi", Path(__file__).with_name("expand-wiktionary.py"))
m = module_from_spec(spec)
spec.loader.exec_module(m)

class ExpandedWiktionary(unittest.TestCase):
    def test_download_link_from_published_page(self):
        self.assertEqual(m.resolve_download("https://kaikki.org/dictionary/Korean/index.html", '<a href="words.jsonl">Download</a>'), "https://kaikki.org/dictionary/Korean/words.jsonl")
        with self.assertRaises(ValueError):
            m.resolve_download("https://kaikki.org/", '<a href="https://evil.test/words.jsonl">Download</a>')
    def test_only_concise_glosses_not_form_of(self):
        row = {"word":"눈","lang_code":"ko","pos":"noun","senses":[{"glosses":["眼睛、雪。"]},{"glosses":["眼"],"form_of":[{"word":"눈"}]},{"glosses":["指人眼的器官"]}]}
        self.assertEqual([x["label"] for x in m.chinese_rows(row)], ["眼睛","雪"])
    def test_unknown_pos_and_non_korean_rejected(self):
        self.assertEqual(m.chinese_rows({"word":"눈","lang_code":"ko","pos":"unknown","senses":[{"glosses":["雪"]}]}), [])
