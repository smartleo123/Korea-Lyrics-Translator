"""Build a separate, ID-aligned Korean orthography index. Never infer it from zh."""
from standard_origins import ARCHIVE, NOTICE, build_standard
from collections import defaultdict, Counter
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from urllib.request import urlopen
import json
import re
import sys
import tarfile
import time
import unicodedata

KR = 'e7249562dca526461a347eb2cc5a2e67a17c4488'
LIB = '7aa71a1477093f8e26598e702bb74a08d880bf51'
XML = (f'https://codeload.github.com/spellcheck-ko/korean-dict-nikl-krdict/tar.gz/{KR}',
       'fa7d4402555e4da5e02e318b013605381d21ea2fe08fd657f37f7d3a57510b74')
TXT = (f'https://raw.githubusercontent.com/libhangul/libhangul/{LIB}/data/hanja/hanja.txt',
       'b1004034589f1357daaea3534a6136f6b5ef825afa8779886b20f0b7908bbe3b')


def verified(source, local):
    url, digest = source
    if local:
        data = Path(local).read_bytes()
    else:
        for attempt in range(4):
            try:
                with urlopen(url, timeout=120) as response:
                    data = response.read()
                break
            except OSError:
                if attempt == 3:
                    raise
                time.sleep(2 ** attempt)
    if sha256(data).hexdigest() != digest:
        raise ValueError('Unexpected SHA-256 for ' + url)
    return data


def neighbors(word, entry):
    # Keep only one adjacent word in a short dictionary phrase. The side
    # and grammatical particle are significant. Never learn from sentences.
    for phrase in re.findall(r'att="type" val="구"\s*/>\s*<feat att="example" val="([^"]+)"', entry):
        terms = phrase.rstrip('. ').split()
        if len(terms) != 2:
            continue
        left, right = terms
        if right == word and re.fullmatch('[가-힣]{2,6}', left):
            yield '<' + left
        if left.startswith(word) and re.fullmatch('[가-힣]{2,7}', right):
            suffix = left[len(word):]
            if suffix not in ('', '가', '이', '을', '를', '에', '의', '에서', '으로', '로'):
                continue
            if right in ('있다', '없다', '되다', '하다', '좋다', '크다', '나다', '가다', '보다'):
                continue
            stem = right[:-1] if right.endswith('다') else right
            yield suffix + '>' + stem


def phrase_index(nouns, phrases, collisions):
    packed = {}
    for word, rows in nouns.items():
        if len(word) < 2 or (len(rows) == 1 and word not in collisions):
            continue
        choices = defaultdict(set)
        for code, _, _ in rows:
            for cue in phrases.get(code, ()):
                choices[cue].add(code)
        retained = {cue: next(iter(ids)) for cue, ids in choices.items() if len(ids) == 1}
        if retained:
            packed[word] = retained
    return packed


def origins(archive):
    result, phrases = {}, {}
    with tarfile.open(fileobj=BytesIO(archive), mode='r:gz') as tar:
        for f in tar:
            if not f.name.endswith('.xml'):
                continue
            entries = tar.extractfile(f).read().decode().split('<LexicalEntry att="id" val="')
            for entry in entries[1:]:
                header = entry.partition('<Sense ')[0]
                attrs = dict(re.findall(r'<feat att="(lexicalUnit|partOfSpeech|origin)" val="([^"]*)"', header))
                lemma = re.search(r'<Lemma>\s*<feat att="writtenForm" val="([^"]*)"', header)
                if lemma and attrs.get('lexicalUnit') == '단어':
                    key = (lemma[1], attrs.get('partOfSpeech'), int(header.partition('"')[0]))
                    result[key] = attrs.get('origin', '')
                    if key[1] == '명사':
                        phrases[key[2]] = set(neighbors(key[0], entry))
    if len(result) != 50031:
        raise ValueError('Incomplete KRDICT headers')
    return result, phrases


def canonical(form):
    form = unicodedata.normalize('NFC', form.replace('▽', ''))
    return form if re.fullmatch('[㐀-鿿]+', form) else ''


def build(out, xml=None, txt=None, standard=None):
    source, phrases = origins(verified(XML, xml))
    text = verified(TXT, txt).decode()
    # Preserve Korean orthography. Standardize only graphic variants, not
    # semantic pairs such as 記/紀 or 機/器.
    variants = str.maketrans('强畵絶秘', '強畫絕祕')
    supplemental = defaultdict(set)
    for line in text.splitlines():
        if line.startswith('#') or ':' not in line:
            continue
        word, spelling, *_ = line.split(':')
        value = canonical(spelling.translate(variants))
        if len(word) == len(value) and re.fullmatch('[가-힣]{2,8}', word):
            supplemental[word].add(value)
    # All competing nouns, including non-Sino words and unmatched new IDs,
    # are retained. A missing spelling is a veto, never a wildcard.
    nouns = {}
    missing = set()
    other = defaultdict(set)
    tags = {'부사': 'MAG', '관형사': 'MM', '감탄사': 'IC', '의존 명사': 'NNB'}
    clues = defaultdict(set)
    by_term = defaultdict(set)
    frequency = Counter()
    predicates = defaultdict(set)
    typed = defaultdict(set)
    matched = 0
    for path in sorted((out / 'shards/core').glob('*.json')):
        for word, group in json.loads(path.read_bytes()).items():
            for entry in group:
                pos, code = entry.get('p'), entry.get('i')
                # Incidental usage in other entries only. Count distinct entries
                # containing the prefix, so repeating a phrase cannot boost it.
                prefixes = set()
                for sense in entry.get('s', []):
                    for sentence in [sense.get('d', ''), *sense.get('ex', [])]:
                        for term in re.findall('[가-힣]{2,}', sentence or ''):
                            if not term.startswith(word):
                                prefixes.add(term[:2])
                frequency.update(prefixes)
                origin = source.get((word, pos, code))
                if pos == '명사':
                    matched += origin is not None
                    if origin is None and len(group) == 1:
                        missing.add(word)
                    spelling = canonical((origin or '').split('/')[0])
                    grade = int(entry['lv'][0]) if entry.get('lv') else 0
                    nouns.setdefault(word, []).append([code, spelling if len(spelling) == len(word) else '', grade])
                    # Only keep short, discriminating collocates. No sentences are shipped.
                    if len(group) > 1 or len(supplemental.get(word, ())) > 1:
                        for sense in entry.get('s', []):
                            for sentence in [sense.get('d', ''), *sense.get('ex', [])]:
                                for term in re.findall('[가-힣]{2,}', sentence or ''):
                                    if term.startswith(word):
                                        continue
                                    term = re.sub(r'(?:에게|에서|까지|처럼|으로|을|를|은|는|이|가|에|도|과|와|의|로|만)$', '', term)
                                    if len(term) >= 2:
                                        clues[code].add(term[:2])
                                        by_term[term[:2]].add(code)
                elif pos in tags:
                    value, _, ending = (origin or '').partition(' ')
                    form = canonical(value.split('/')[0])
                    valid = len(form) >= 2 and len(word) == len(form) + len(ending) and word.endswith(ending)
                    other[tags[pos] + word].add(form if valid else '')
                elif pos in ('동사', '형용사') and word.endswith(('하다', '되다')):
                    form, _, ending = (origin or '').partition(' ')
                    spelling = canonical(form.split('/')[0])
                    valid = ending == word[-2:] and len(spelling) == len(word)-2
                    predicates[word].add(spelling if valid else '')
                    typed[('VA' if pos == '형용사' else 'VV') + word].add(spelling if valid else '')
    if matched < 28000 or len(supplemental) < 180000:
        raise ValueError(f'Incomplete origins: {matched} nouns, {len(supplemental)} supplemental')
    only = {w: next(iter(s)) if len(s) == 1 else '' for w, s in predicates.items()}
    # Preserve verb/adjective distinctions even when the surface is identical.
    only.update({key: next(iter(s)) for key, s in typed.items()
                 if len(s) == 1 and '' not in s and not only[key[2:]]})
    # A single newer entry absent from the old XML is unknown, unlike an
    # explicit native origin. Permit an independent whole-word cross-check.
    unaligned = {w: next(iter(supplemental[w])) for w in missing
                 if len(supplemental.get(w, ())) == 1}
    extra = {w: next(iter(s)) for w, s in supplemental.items() if len(s) == 1 and w not in nouns}
    collisions = {w: len(forms) for w, forms in supplemental.items() if len(forms) > 1 }
    common = {w: 1 for w in collisions if w in nouns and frequency[w] >= 20}
    context = {}
    for word, rows in nouns.items():
        if len(rows) == 1 and (not rows[0][1] or word not in collisions):
            continue
        shared = set()
        for code, _, _ in rows:
            for other_code, _, _ in rows:
                if code != other_code:
                    shared.update(clues[code] & clues[other_code])
        for code, _, _ in rows:
            cues = sorted(t for t in clues[code] - shared if len(by_term[t]) <= 80)
            if cues:
                context[code] = ''.join(cues)
    modifiers = {w: next(iter(s)) for w, s in other.items() if len(s) == 1 and '' not in s}
    index = dict(version=3, revision=out.name, nouns=nouns, predicates=only,
                 extra=extra, collisions=collisions, common=common, modifiers=modifiers, context=context, unaligned=unaligned)
    index["phrases"] = phrase_index(nouns, phrases, collisions)
    build_standard(verified(ARCHIVE, standard), index)
    for word in missing:
        spelling = index['standard'].get(word)
        if spelling:
            nouns[word][0][1] = spelling
    path = out / 'origins-v3.json'
    path.write_text(json.dumps(index, ensure_ascii=False, separators=(',', ':'), sort_keys=True))
    notice = f"""Korean orthography index · origins-v3.json
Nouns, predicates and adjacent phrase terms (selected and aligned by lemma, part of speech and entry ID)
국립국어원 한국어기초사전 https://krdict.korean.go.kr/
https://github.com/spellcheck-ko/korean-dict-nikl-krdict/tree/{KR}
https://github.com/basickorean/basickorean-vocab/tree/{out.name}
Adapted KRDICT data is licensed under CC BY-SA 2.0 KR
https://creativecommons.org/licenses/by-sa/2.0/kr/

{NOTICE}
Supplementary conversions and collision flags (filtered and NFC normalized)
{TXT[0]}
"""
    (out / 'origins-LICENSE.txt').write_text(notice + text.split('\n\n', 1)[0] + '\n')
    print(f'Origins: {matched} noun IDs, {len(only)} predicate keys, {len(extra)} supplementary readings')


if __name__ == '__main__':
    build(Path(sys.argv[1]), *sys.argv[2:])
