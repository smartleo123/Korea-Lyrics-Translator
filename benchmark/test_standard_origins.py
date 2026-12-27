"""Protect the build-time boundary between native and Sino-Korean roots."""
from collections import defaultdict
import unittest

from scripts.standard_origins import derived_key, register_derived


class TypedOriginsTest(unittest.TestCase):
    def test_suffix_must_match_the_part_of_speech(self):
        self.assertEqual(derived_key('탄생하다', '동사'), ('VV', '탄생'))
        self.assertEqual(derived_key('완성되다', '동사'), ('VV', '완성'))
        self.assertEqual(derived_key('자연스럽다', '형용사'), ('VA', '자연'))
        self.assertEqual(derived_key('정확히', '부사'), ('MAG', '정확'))
        self.assertIsNone(derived_key('정확히', '명사'))
        self.assertIsNone(derived_key('탄생하다', '부사'))

    def test_native_competitor_does_not_disappear_at_build_time(self):
        records = defaultdict(set)
        key = register_derived(records, '소중하다', '형용사', '所重', '혼종어')
        self.assertEqual(key, ('소중', '所重', 'VA소중하다'))
        # Inject a competing entry to verify the explicit veto marker.
        self.assertIsNone(register_derived(records, '소중하다', '형용사', '', '고유어'))
        self.assertEqual(records['VA소중하다'], {'', '所重'})

    def test_reject_misaligned_and_non_hanja_strings(self):
        for raw in ['自然然', '自', '자然', 'AB']:
            records = defaultdict(set)
            self.assertIsNone(register_derived(records, '자연스럽다', '형용사', raw, '혼종어'))
            self.assertEqual(records['VA자연스럽다'], {''})
