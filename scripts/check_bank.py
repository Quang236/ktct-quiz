"""Check extraction coverage, provenance, and question bank integrity."""
from collections import Counter
import json
from build_bank import (
    ROOT, TMP, DATA, chapter_reviews, choices, equality, final_reviews,
    inferred_reviews, signature, source_chapter,
)

from import_700 import rows as import_rows

def read(path):
    return json.loads(path.read_text())

original = read(TMP / 'extracted.json')
official = read(DATA / 'questions.json')
review = read(ROOT / 'materials-review.json')
status = read(DATA / 'status.json')
all_items = official + review

def source_key(source):
    return source['file'], source.get('chapter'), source['number'], source['page']

source_counts = Counter(source_key(q['source']) for q in original)
bank_counts = Counter(source_key(source) for q in all_items for source in q['sources'])
assert bank_counts == source_counts
added = [q for q in original if q['id'].startswith('s700-')]
assert len(all_items) + status['duplicates'] == len(original) == status['extracted'] == 1529 + len(added)
assert not added or len(added) == 700
assert len(review) == status['review']
assert len({q['id'] for q in all_items}) == len(all_items)
assert len({signature(q) for q in all_items}) == len(all_items)
assert status['chapters'] == [sum(q['chapter'] == n for q in official) for n in range(1, 7)]
assert status['inferred'] == sum(q['answerOrigin'] == 'inferred' for q in official)
assert status['verified'] == sum(q['answerOrigin'] == 'verified' for q in official)
decisions = [
    line.split('\t') for line in (ROOT / 'scripts/review-82.tsv').read_text().splitlines()
]
by_id = {q['id']: q for q in all_items}
option_feedback = read(DATA / 'option-feedback.json')
official_ids = {q['id'] for q in official}
if added:
    missing_feedback = official_ids - option_feedback.keys()
    assert not missing_feedback, sorted(missing_feedback)
    focus_ids = read(DATA / 'focus-questions.json')
    assert len(focus_ids) == len(set(focus_ids))
    assert set(focus_ids) <= official_ids
    assert {by_id[ident]['chapter'] for ident in focus_ids} == set(range(1, 7))
    practice_chapters = read(DATA / 'chapter-practice.json')
    assert len(practice_chapters) == 6
    practice_ids = set()
    for chapter, ids in enumerate(practice_chapters, start=1):
        assert ids and len(ids) == len(set(ids)), chapter
        assert set(ids) <= official_ids, chapter
        assert all(by_id[ident]['chapter'] == chapter for ident in ids), chapter
        practice_ids.update(ids)
    assert set(focus_ids) <= practice_ids
for ident, explanations in option_feedback.items():
    if not added and ident not in by_id:
        continue
    assert ident in official_ids, ident
    q = by_id[ident]
    assert explanations.keys() == {text for i, text in enumerate(q['options']) if i != q['answer']}, ident
    assert all(isinstance(text, str) and text.strip() for text in explanations.values()), ident
reviewed_chapters = chapter_reviews(bool(added))
assert reviewed_chapters.keys() <= by_id.keys()
for q in all_items:
    assert 1 <= q['chapter'] <= 6, q['id']
    printed_chapter = source_chapter(q)
    if printed_chapter is not None:
        assert q['chapter'] == printed_chapter, q['id']
    elif q['id'] in reviewed_chapters:
        assert q['chapter'] == reviewed_chapters[q['id']], q['id']
final = final_reviews()
imports = {row[0]: row[1:] for row in import_rows('review-700.tsv')} if added else {}
old_aliases = {source: target for source, target in import_rows('aliases-700.tsv')
               if added and not source.startswith('s700-')}
updated = set(imports) | set(old_aliases)
for question_id, choice, reference, reasoning in decisions:
    if question_id in final or question_id in updated:
        continue
    q = by_id[question_id]
    assert q['verification']['reference'] == reference
    if choice == '-':
        assert q['answer'] is None and q['reviewReasons'] == [reasoning], question_id
    else:
        assert q['answerOrigin'] == 'verified' and q['answer'] == ord(choice) - ord('A'), question_id
        assert q['explanation'] == reasoning and 'reviewReasons' not in q, question_id
original_by_source = {source_key(q['source']): q for q in original}
inference_decisions = inferred_reviews()
assert len(inference_decisions) == 435
for question_id, (choice, reference, reasoning) in inference_decisions.items():
    if question_id in final or question_id in updated:
        continue
    q = by_id[question_id]
    assert q['verification']['reference'] == reference
    if choice == '-':
        assert q['answer'] is None and q['reviewReasons'] == [reasoning], question_id
        assert q['verification']['previousInference'] in "ABCD", question_id
    else:
        assert q['answerOrigin'] == 'verified' and q['explanation'] == reasoning, question_id
        if choice != '=':
            assert q['answer'] == ord(choice) - ord('A'), question_id
assert sum(q['key'] is not None for q in original) == 840 + len(added)
assert all(q['answer'] is None and q['reviewReasons'] for q in review)
assert all(q['verification']['reference'].strip() for q in all_items)
assert status['inferred'] == 0
for q in all_items:
    canonical = original_by_source[source_key(q['sources'][0])]
    assert q['text'] == canonical['text'] and q['options'] == choices(canonical), q['id']
for question_id, (action, reference, reasoning) in final.items():
    if question_id in updated:
        continue
    q = by_id[question_id]
    assert q['verification']['reference'] == reference, question_id
    if action == '-':
        assert q['answer'] is None and q['reviewReasons'] == [reasoning], question_id
    else:
        assert q['explanation'] == reasoning and 'reviewReasons' not in q, question_id
        if action != '=':
            assert q['answer'] == ord(action) - ord('A'), question_id

if added:
    from final_review import TEXTBOOK

    imported = status['import700']
    assert imported['extracted'] == imported['merged'] + imported['newAccepted'] + imported['newReview'] == 700
    assert imported['oldMerged'] == len(old_aliases)
    marks = {source_key(mark['source']): mark for q in all_items for mark in q['sourceAnswers']
             if mark['source']['file'].startswith('700-')}
    assert len(marks) == 700
    for raw in added:
        mark = marks[source_key(raw['source'])]
        assert mark['letter'] == raw['key'] and mark['option'] == raw['parts'][raw['key']], raw['id']
    for ident, (chapter, edition, choice, reference, reason) in imports.items():
        q = by_id[ident]
        expected_chapter = source_chapter(q) or reviewed_chapters.get(ident, int(chapter))
        assert q['chapter'] == expected_chapter, ident
        if reference.startswith('Chương '):
            reference = f'{TEXTBOOK}, {reference}'
        assert q['verification']['reference'] == reference, ident
        if choice == '-':
            assert q['answer'] is None and q['reviewReasons'] == [reason], ident
        else:
            assert q['answer'] == ord(choice) - ord('A') and q['explanation'] == reason, ident


for q in official:
    assert 3 <= len(q['options']) <= 4
    assert q['text'] and q['explanation'] and all(q['options'])
    assert 0 <= q['answer'] < len(q['options'])
    answer = equality(q['options'][q['answer']])
    assert [equality(option) for option in q['options']].count(answer) == 1
    if q['answerOrigin'] == 'source':
        assert any(
            equality(original_by_source[source_key(mark['source'])]['parts'][mark['letter']]) == answer
            for mark in q['sourceAnswers']
        ), q['id']

for file, total in Counter(source['file'] for q in all_items for source in q['sources']).items():
    print(f'{total} câu · {file}')
print(f"{len(official)} câu hợp lệ · {status['duplicates']} lượt trùng · {len(review)} câu cần xác minh")
print("Phân bố theo chương", status['chapters'])
