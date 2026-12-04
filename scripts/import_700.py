"""Merge the reviewed 700-question edition after resolving the older bank."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def rows(name):
    for line in (ROOT / 'scripts' / name).read_text().splitlines():
        if line and not line.startswith('#'):
            yield line.split('\t')


def import_700(accepted, review, original, added, textbook, signature):
    if not added:
        return 0, {}

    entries = {q['id']: q for q in accepted + review}
    planned = dict(rows('aliases-700.tsv'))
    old_aliases = {source: target for source, target in planned.items() if not source.startswith('s700-')}
    by_source = {tuple(sorted(source.items())): q['id'] for q in entries.values() for source in q['sources']}
    old_targets = {q['id']: by_source[tuple(sorted(q['source'].items()))] for q in original}
    for source, target in old_aliases.items():
        duplicate = entries.pop(source)
        kept = entries[target]
        kept['sources'].extend(duplicate['sources'])
        kept['sourceAnswers'].extend(duplicate['sourceAnswers'])

    raw = {q['id']: q for q in added}
    new_unique = set()
    by_signature = {signature(q): q['id'] for q in entries.values()}
    for item in added:
        ident = item['id']
        number = item['source']['number']
        source = item['source']
        letter = item['key']
        assert letter in item['parts'], ident
        mark = {'source': source, 'letter': letter, 'notation': 'key', 'option': item['parts'][letter]}
        options = [item['parts'][key] for key in sorted(item['parts'])]
        candidate = dict(id=ident, text=item['text'], options=options, sources=[source],
                         sourceAnswers=[mark], answer=None, answerOrigin=None, explanation=None)
        if number <= 666:
            # The first 666 questions run in the same order as the 689 edition.
            # This grouping was checked for formula-printing and wording variants.
            target = old_targets[f's689-{number}']
            target = old_aliases.get(target, target)
        else:
            target = planned.get(ident) or by_signature.get(signature(candidate))
        if target:
            kept = entries[target]
            kept['sources'].append(source)
            kept['sourceAnswers'].append(mark)
        else:
            entries[ident] = candidate
            by_signature[signature(candidate)] = ident
            new_unique.add(ident)

    decisions = {}
    repaired = reconsidered = 0
    for ident, chapter, display, choice, reference, reason in rows('review-700.tsv'):
        assert ident not in decisions and choice in ('-', 'A', 'B', 'C', 'D')
        decisions[ident] = choice
        item = entries[ident]
        was_pending = item['answer'] is None
        if display != '-':
            variant = raw[display]
            assert variant['source'] in item['sources']
            item['sources'].remove(variant['source'])
            item['sources'].insert(0, variant['source'])
            item['text'] = variant['text']
            item['options'] = [variant['parts'][key] for key in sorted(variant['parts'])]
        explanation = item.setdefault('verification', {})
        explanation['reference'] = f'{textbook}, {reference}' if reference.startswith('Chương ') else reference
        explanation.pop('originalAnswer', None)
        item['chapter'] = int(chapter)
        if choice == '-':
            item.update(answer=None, answerOrigin=None, explanation=None, reviewReasons=[reason])
        else:
            answer = ord(choice) - ord('A')
            assert answer < len(item['options']), ident
            item.update(answer=answer, answerOrigin='verified', explanation=reason)
            item.pop('reviewReasons', None)
            printed = next((source['letter'] for source in item['sourceAnswers']
                            if source['source'] == item['sources'][0]), None)
            if printed and printed != choice:
                explanation['originalAnswer'] = printed
            if was_pending and ident not in new_unique:
                repaired += 1
        if not was_pending and choice == '-':
            reconsidered += 1
    assert new_unique <= decisions.keys(), new_unique - decisions.keys()

    accepted[:] = [q for q in entries.values() if q['answer'] is not None]
    review[:] = [q for q in entries.values() if q['answer'] is None]
    return len(added) - len(new_unique) + len(old_aliases), {
        'extracted': len(added),
        'merged': len(added) - len(new_unique),
        'oldMerged': len(old_aliases),
        'newAccepted': sum(entries[ident]['answer'] is not None for ident in new_unique),
        'newReview': sum(entries[ident]['answer'] is None for ident in new_unique),
        'recovered': repaired,
        'reconsidered': reconsidered,
    }
