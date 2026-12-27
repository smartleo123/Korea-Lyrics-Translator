"""Build noun and predicate indices. Read no example data, only lexical tables."""
from collections import defaultdict, Counter
from io import BytesIO, TextIOWrapper
import re
import tarfile
import unicodedata

ARCHIVE = ('https://github.com/ongocompany/hanjadict-data/releases/download/v2026.10.22/'
           'hanjadict-data-2026.10.22-tsv.tar.gz',
           'e0648d3c4593ba4f3ea33fca31fa170d5297796689723918df694edc8384fcb9')

NOTICE = """Additional noun and predicate readings and contrasting Korean definition cues
국립국어원 표준국어대사전·한국어기초사전, CC-CEDICT, Unicode Unihan 을 바탕으로 한 한중종합사전 사전 데이터 (CC BY-SA 4.0)
https://github.com/ongocompany/hanjadict-data/releases/tag/v2026.10.22
https://github.com/ongocompany/hanjadict-data/blob/3ef8ead6c0798b48c2279abba40fc75b7b1018c4/ATTRIBUTION.md
Only ko_words and ko_senses used. Filtered, normalized and compressed.
Adapted supplemental data under https://creativecommons.org/licenses/by-sa/4.0/
Underlying NIKL data https://stdict.korean.go.kr/ and https://krdict.korean.go.kr/
https://creativecommons.org/licenses/by-sa/2.0/kr/
"""


def table(tar, name, columns):
    path = 'hanjadict-data-2026.10.22-tsv/' + name + '.tsv'
    with TextIOWrapper(tar.extractfile(path), encoding='utf8') as stream:
        if next(stream).strip().split('\t') != columns.split():
            raise ValueError('Unexpected headers for ' + name)
        for line in stream:
            yield line.rstrip('\n').split('\t')


def derived_key(word, pos):
    """Indexed by the grammatical category of the *whole* source lemma."""
    if pos == '부사' and word.endswith('히'):
        return 'MAG', word[:-1]
    if pos in ('동사', '형용사'):
        for suffix in ('하다', '되다', '스럽다'):
            if word.endswith(suffix):
                return ('VV' if pos == '동사' else 'VA'), word[:-len(suffix)]
    return None


def register_derived(table, word, pos, raw, kind):
    parts = derived_key(word, pos)
    if not parts:
        return
    tag, stem = parts
    if len(stem) < 2:
        return
    form = unicodedata.normalize('NFC', raw)
    # Native homophones and mixed forms of the wrong length are vetoes.
    valid = kind == '혼종어' and len(form) == len(stem) and re.fullmatch('[㐀-鿿]+', form)
    table[tag + word].add(form if valid else '')
    if valid:
        return stem, form, tag + word


def build_standard(archive, index):
    forms = defaultdict(set)
    entries = {}
    derived = defaultdict(set)
    derived_entries = {}
    with tarfile.open(fileobj=BytesIO(archive), mode='r:gz') as tar:
        columns = 'id headword homonym_no hanja word_type pos pronunciation is_affix level rank'
        for code, word, _, raw, kind, pos, _, affix, _, _ in table(tar, 'ko_words', columns):
            if affix != '0' or not re.fullmatch('[가-힣]{2,8}', word):
                continue
            if pos != '명사':
                origin = register_derived(derived, word, pos, raw, kind)
                if origin:
                    derived_entries[code] = origin
                continue
            raw = unicodedata.normalize('NFC', raw)
            # Concatenated variants and mixed-origin spellings are not
            # automatically divisible into independent readings.
            valid = kind == '한자어' and len(word) == len(raw) and re.fullmatch('[㐀-鿿]+', raw)
            form = raw if valid else ''
            if not valid and kind == '한자어' and len(raw) == 2 * len(word):
                # Alternative glyphs are sometimes concatenated. Accept the
                # leading variant only when the learner record confirms it.
                first = raw[:len(word)]
                if any(r[1] == first for r in index['nouns'].get(word, [])):
                    form = first
            forms[word].add(form)
            entries[code] = (word, form)
        if len(forms) < 120000:
            raise ValueError('Incomplete noun table')
        cues = defaultdict(set)
        predicates = defaultdict(set)
        df = Counter()
        related = defaultdict(Counter)
        general = defaultdict(set)
        people, places = set(), set()
        for code, _, description, domain in table(tar, 'ko_senses', 'word_id sense_no definition category'):
            if code in derived_entries:
                stem, spelling, key = derived_entries[code]
                terms = {t[:2] for t in re.findall('[가-힣]{2,}', description) if not t.startswith(stem)}
                if len(forms.get(stem, ())) > 1 and spelling in forms[stem]:
                    cues[stem, spelling].update(terms)
                if len(derived[key]) > 1 and '' not in derived[key]:
                    predicates[key, spelling].update(terms)
            if code not in entries:
                continue
            word, form = entries[code]
            if domain == '인명':
                people.add(word)
            if domain == '지명':
                places.add(word)
            terms = {t[:2] for t in re.findall('[가-힣]{2,}', description)
                     if not t.startswith(word)}
            df.update(terms)
            if form and len(word) > 2:
                for root, value in [(word[:2], form[:2]), (word[-2:], form[-2:])]:
                    if len(forms.get(root, ())) > 1 and value in forms[root]:
                        related[root, value].update(terms - {root})
            if len(forms[word]) > 1:
                cues[word, form].update(terms)
                if not domain:
                    general[word].add(form)
    # A key absent from this table means that only the original sources apply.
    # Empty string explicitly warns of a non-Sino or non-aligned reading.
    standard = {}
    contrast = {}
    verified_long = {}
    for word, choices in sorted(forms.items()):
        if len(choices) == 1:
            value = next(iter(choices))
            standard[word] = value
            if value:
                # Retain independent whole-word agreement for long proper
                # nouns, excluding personal names and any learner conflict.
                previous = index['extra'].pop(word, None)
                if previous == value and word not in people and len(word) >= 3:
                    if word in places:
                        verified_long[word] = 'place'
                    elif len(word) >= 4:
                        verified_long[word] = 'long'
            continue
        for code, form, _ in index['nouns'].get(word, []):
            if form not in choices:
                continue
            # Include the Korean collocate when the precise particle
            # pattern is absent. Remove terms shared by competing senses.
            for cue, entry in index['phrases'].get(word, {}).items():
                term = cue[1:] if cue.startswith('<') else cue.split('>')[1]
                if code == entry and len(term) >= 2 and term[:2] != word:
                    cues[word, form].add(term[:2])
        for form in choices:
            cues[word, form].update(t for t, count in related[word, form].items() if count >= 2)
        counts = Counter(t for form in choices for t in cues[word, form])
        options = []
        for form in sorted(choices):
            specific = sorted((t for t in cues[word, form] if counts[t] == 1 and df[t] <= (900 if form in general[word] else 500)),
                              key=lambda t: (df[t], t))
            options.append([form, ''.join(specific[:24]), int(form in general[word])])
        contrast[word] = options
    # Empty entries explicitly veto homophones. For multiple attested
    # non-native spellings, pack only cues unique to a single reading.
    index['derived'] = {}
    for key, values in derived.items():
        if len(values) == 1 or '' in values:
            index['derived'][key] = '' if '' in values else next(iter(values))
            continue
        counts = Counter(t for value in values for t in predicates[key, value])
        alternatives = []
        for value in sorted(values):
            distinct = [t for t in predicates[key, value] if counts[t] == 1 and df[t] <= 800]
            alternatives.append([value, ''.join(sorted(distinct, key=lambda t: (df[t], t))[:12])])
        index['derived'][key] = alternatives
    index.update(standard=standard, contrast=contrast, verifiedLong=verified_long)
    print(f'Standard noun index: {len(standard)} unique keys, {len(contrast)} homographs')
