"""Build the versioned quiz bank and a separate review queue from extracted data."""
from collections import Counter
from pathlib import Path
import json
import re
import unicodedata

from final_review import TEXTBOOK, textbook_reference
from import_700 import import_700, rows

ROOT = Path(__file__).resolve().parents[1]
TMP = Path('/tmp/ktct-work')
DATA = ROOT / 'src' / 'data'


def norm(s):
    s = unicodedata.normalize('NFKC', s).casefold()
    s = re.sub(r"[’′]", "'", s)
    s = s.replace('p\u0304', 'lợi_nhuận_bình_quân')
    s = re.sub(r"(?<=\d)[.,](?=\d)", "·", s)
    s = re.sub(r"(?<=\d)\s*[-−]\s*(?=\d)", " − ", s)
    for a, b in [('hoá', 'hóa'), ('hoà', 'hòa'), ('hoả', 'hỏa'), ('hoạ', 'họa'),
                 ('luỹ','lũy'), ('tuý','túy'), ('tỷ','tỉ'), ('quí','quý'), ('thuỷ','thủy'),
                 ('kỉ','kỷ')]:
        # Common spelling variants should not affect matching.
        s = s.replace(a, b)
    return ' '.join(re.findall(r'[\w]+|[%+×=/<>≤≥≠·−\u0027-]', s))


def equality(s):
    s = norm(s)
    return ' '.join(re.findall(r'\w+|[%+×=/<>≤≥≠·−\u0027]', s))


def signature(q):
    fields = tuple(equality(value) for value in q['options'])
    positional = any(re.match(r'^(cả|a và|b và|c và|chỉ a|chỉ b|câu [a-d]|phương án [a-d])\b', x) for x in fields)
    return equality(q['text']), fields if positional else tuple(sorted(fields))


def choices(q):
    return [q['parts'][label] for label in sorted(q['parts'])]


# The ranges describe consecutive topics in the unsectioned compilation.
# More specific question-level concepts take precedence.
def default_old(n):
    for stop, ch in [(67,1),(128,2),(338,3),(444,4),(466,2),(494,3),(554,5),
                     (567,6),(574,5),(589,2),(596,3),(629,2),(655,5),(669,3),
                     (675,2),(680,6),(683,2),(685,5),(686,6),(687,5),(688,1),(689,5)]:
        if n <= stop:
            return ch
    raise ValueError(n)


def concepts():
    rows = []
    for line in (ROOT / 'scripts/concepts.tsv').read_text().splitlines():
        chapter, stem, answer, note = line.split('\t')
        rows.append((int(chapter), re.compile(stem), re.compile(answer), note))
    return rows


CONCEPTS = concepts()


def note_for(q, key, chapter=None):
    stem = norm(q['text'])
    answer = norm(q['parts'].get(key, ''))
    ranked = []
    for ch, find, fits, note in CONCEPTS:
        if chapter and chapter != ch:
            continue
        match = find.search(stem)
        supports = fits.search(answer)
        if match:
            ranked.append((len(match[0]) + (10 if supports else 0), ch, note, bool(supports)))
    if ranked:
        score, ch, note, supports = max(ranked)
        return ch, note, score, supports
    return chapter, '', 0, False


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def manual_answers():
    manual = {}
    path = ROOT / 'scripts/inferred.tsv'
    if path.exists():
        for line in path.read_text().splitlines():
            if not line or line.startswith('#'):
                continue
            start, keys, *rest = line.split('\t')
            for index, key in enumerate(keys.replace(' ', ''), int(start)):
                if key in 'ABCD':
                    assert index not in manual
                    manual[index] = key
    return manual


def inferred_reviews():
    reviews = {}
    for line in (ROOT / 'scripts/review-435.tsv').read_text().splitlines():
        if not line or line.startswith('#'):
            continue
        numbers, choice, reference, reasoning = line.split('\t')
        assert choice in ('=', '-', 'A', 'B', 'C', 'D') and reference and reasoning
        reference = re.sub(
            r'\bGT([1-6])(?=[: ,]|$)',
            r'Giáo trình Kinh tế chính trị Mác – Lênin (2021), Chương \1',
            reference,
        )
        for number in numbers.split(','):
            question_id = f's689-{int(number)}'
            assert question_id not in reviews, question_id
            reviews[question_id] = (choice, reference, reasoning)
    return reviews


def final_reviews():
    decisions = {}
    for line in (ROOT / 'scripts/final-review.tsv').read_text().splitlines():
        if not line or line.startswith('#'):
            continue
        question_id, action, reference, reasoning = line.split('\t')
        assert question_id not in decisions and action in ('=', '-', 'A', 'B', 'C', 'D')
        if reference.startswith('Chương '):
            reference = f'{TEXTBOOK}, {reference}'
        decisions[question_id] = (action, reference, reasoning)
    return decisions


def chapter_reviews(include_700):
    decisions = {}
    for chapter, question_ids, reason in rows('chapter-review.tsv'):
        chapter = int(chapter)
        assert 1 <= chapter <= 6 and reason.strip()
        for question_id in question_ids.split(','):
            if include_700 or not question_id.startswith('s700-'):
                assert question_id not in decisions, question_id
                decisions[question_id] = chapter
    return decisions


def source_chapter(question):
    return next((source['chapter'] for source in question['sources'] if 'chapter' in source), None)


def main():
    extract = json.loads((TMP / 'extracted.json').read_text())
    added = [q for q in extract if q['id'].startswith('s700-')]
    original_questions = [q for q in extract if not q['id'].startswith('s700-')]
    manual = manual_answers()
    underlined = {int(n): letters[0] for n, letters in json.loads((ROOT / 'scripts/underlined-answers.json').read_text()).items() if len(letters) == 1}
    corrections = json.loads((ROOT / 'scripts/assessment.json').read_text())
    aliases = json.loads((ROOT / 'scripts/duplicate-questions.json').read_text())
    notes = {}
    for line in (ROOT / 'scripts/notes.tsv').read_text().splitlines():
        numbers, note = line.split('\t')
        for number in numbers.split(','):
            notes['s' + number] = note
    reviews = {}
    for line in (ROOT / 'scripts/review-82.tsv').read_text().splitlines():
        question_id, choice, reference, reasoning = line.split('\t')
        assert question_id not in reviews
        assert choice in ('-', 'A', 'B', 'C', 'D') and reference and reasoning
        reviews[question_id] = (choice, reference, reasoning)
    reviewed_inferred = inferred_reviews()
    final = final_reviews()
    merged = {}
    signatures = {}
    review = []
    duplicates = 0
    accepted = []
    for raw in sorted(original_questions, key=lambda q: not q['chapter']):
        old = not raw['chapter']
        source = raw['source']
        labels = sorted(raw['parts'])
        q = dict(id=raw['id'], text=raw['text'], options=choices(raw), chapter=raw['chapter'],
                 sources=[source])
        assessment = corrections.get(q['id'], {})
        source_key = raw['key'] if not old else underlined.get(source['number'])
        inferred = manual.get(source['number']) if old else None
        key = source_key or inferred
        chapter, explanation, score, supports = note_for(raw, key, q['chapter'] or None)
        if old:
            q['chapter'] = assessment.get('chapter', chapter if score >= 16 else default_old(source['number']))
            _, alternate, _, _ = note_for(raw, key, q['chapter'])
            explanation = alternate or explanation
        else:
            q['chapter'] = assessment.get('chapter', q['chapter'])
        explanation = assessment.get('note', notes.get(q['id'], explanation))
        q['sourceAnswers'] = []
        if source_key:
            q['sourceAnswers'].append({'source': source, 'letter': source_key, 'notation': 'underlined' if old else 'key'})
        q['answer'] = labels.index(key) if key in labels else None
        q['answerOrigin'] = ('source' if source_key else 'inferred') if q['answer'] is not None else None
        q['explanation'] = explanation or None
        reasons = []
        if len(labels) < 3 or not q['text'] or any(not option for option in q['options']):
            reasons.append('Cấu trúc câu hoặc phương án cần đối chiếu bản PDF.')
        if source_key and inferred and source_key != inferred:
            reasons.append('Đáp án gạch chân trong PDF khác với đáp án suy luận khi đối chiếu kiến thức.')
            q['inferredAnswer'] = inferred
        if assessment.get('review'):
            reasons.append(assessment['review'])
        s = signature(q)
        if q['id'] in aliases:
            target = aliases[q['id']]
            assert target in signatures, (q['id'], target)
            canonical = signatures[target]
            assert s[1] == canonical[1], (q['id'], target, s[1], canonical[1])
            s = canonical
        signatures[q['id']] = s
        if s in merged:
            previous = merged[s]
            previous['sources'].extend(q['sources'])
            previous['sourceAnswers'].extend(q['sourceAnswers'])
            duplicates += 1
            if q['answer'] is not None:
                actual = equality(q['options'][q['answer']])
                prev = previous['answer']
                if prev is not None and actual != equality(previous['options'][prev]):
                    previous['_reasons'].append('Các nguồn hoặc đáp án suy luận cho kết quả khác nhau.')
                elif prev is not None and q['answerOrigin'] == 'source':
                    previous['answerOrigin'] = 'source'
                elif prev is None:
                    previous['answer'] = [equality(option) for option in previous['options']].index(actual)
                    previous['answerOrigin'] = q['answerOrigin']
                    previous['explanation'] = q['explanation']
            previous['_reasons'].extend(reasons)
            continue
        q['_reasons'] = reasons
        merged[s] = q

    for q in merged.values():
        reasons = q.pop('_reasons')
        if q['answer'] is None:
            reasons.append('Chưa xác định được đáp án đủ tin cậy.')
        if q['answer'] is not None and not q['explanation']:
            reasons.append('Cần bổ sung lời giải thích bám sát nội dung câu.')
        decision = reviews.pop(q['id'], None)
        if decision:
            assert reasons, f"Rà soát ngoài danh sách chờ: {q['id']}"
            choice, reference, reasoning = decision
            q['verification'] = {'reference': reference}
            if choice == '-':
                q['answer'] = None
                q['answerOrigin'] = None
                q['explanation'] = None
                reasons = [reasoning]
            else:
                answer = ord(choice) - ord('A')
                assert answer < len(q['options'])
                if q['answerOrigin'] == 'source' and q['answer'] != answer:
                    q['verification']['originalAnswer'] = chr(ord('A') + q['answer'])
                q['answer'] = answer
                q['answerOrigin'] = 'verified'
                q['explanation'] = reasoning
                reasons = []
        if not reasons and q['answerOrigin'] == 'inferred':
            assert q['id'] in reviewed_inferred, f"Câu suy luận chưa được rà: {q['id']}"
            choice, reference, reasoning = reviewed_inferred.pop(q['id'])
            previous = q['answer']
            q['verification'] = {'reference': reference}
            if choice == '-':
                q['verification']['previousInference'] = chr(ord('A') + previous)
                q['answer'] = None
                q['answerOrigin'] = None
                q['explanation'] = None
                reasons = [reasoning]
            else:
                answer = previous if choice == '=' else ord(choice) - ord('A')
                assert 0 <= answer < len(q['options']), q['id']
                if answer != previous:
                    q['verification']['previousInference'] = chr(ord('A') + previous)
                q['answer'] = answer
                q['answerOrigin'] = 'verified'
                q['explanation'] = reasoning
        decision = final.pop(q['id'], None)
        if decision:
            action, reference, reasoning = decision
            verification = q.setdefault('verification', {})
            verification['reference'] = reference
            previous = q['answer']
            if action == '-':
                q.update(answer=None, answerOrigin=None, explanation=None)
                reasons = [reasoning]
            else:
                answer = previous if action == '=' else ord(action) - ord('A')
                assert answer is not None and 0 <= answer < len(q['options']), q['id']
                if previous != answer or q['answerOrigin'] == 'verified':
                    q['answerOrigin'] = 'verified'
                q.update(answer=answer, explanation=reasoning)
                reasons = []
            original = next((mark['letter'] for mark in q['sourceAnswers']
                             if mark['source'] == q['sources'][0]), None)
            if original and q['answer'] != ord(original) - ord('A'):
                verification['originalAnswer'] = original
        if 'verification' not in q:
            q['verification'] = {'reference': textbook_reference(q, norm)}
        if reasons:
            q['reviewReasons'] = list(dict.fromkeys(reasons))
            review.append(q)
        else:
            accepted.append(q)
    assert not reviews, reviews.keys()
    assert not reviewed_inferred, reviewed_inferred.keys()
    assert not final, final.keys()
    merged_700, status700 = import_700(accepted, review, original_questions, added, TEXTBOOK, signature)
    duplicates += merged_700
    reviewed_chapters = chapter_reviews(bool(added))
    for q in accepted + review:
        reviewed_chapter = reviewed_chapters.pop(q['id'], q['chapter'])
        q['chapter'] = source_chapter(q) or reviewed_chapter
    assert not reviewed_chapters, reviewed_chapters.keys()
    accepted.sort(key=lambda q: (q['chapter'], q['id'].startswith('s689'), q['sources'][0]['number']))
    DATA.mkdir(parents=True, exist_ok=True)
    write(DATA / 'questions.json', accepted)
    write(ROOT / 'materials-review.json', review)
    status = dict(processed=True, extracted=len(extract), duplicates=duplicates, review=len(review),
                  inferred=sum(q['answerOrigin'] == 'inferred' for q in accepted),
                  verified=sum(q['answerOrigin'] == 'verified' for q in accepted),
                  chapters=[sum(q['chapter'] == n for q in accepted) for n in range(1,7)])
    if status700:
        status['import700'] = status700
    write(DATA / 'status.json', status)
    print(status, Counter(q['answerOrigin'] for q in accepted))
    print('Pending', Counter(r for q in review for r in q['reviewReasons']))
    assert len(accepted) + len(review) + duplicates == len(extract)


if __name__ == '__main__':
    main()
