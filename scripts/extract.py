"""Extract the supplied question-bank PDFs. Run with Python and pdfplumber installed."""
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path
import pdfplumber

ROOT = Path(__file__).resolve().parents[1]
FILES = sorted((ROOT / 'materials').glob('*.pdf'))
QUESTION = re.compile(r'^Câu\s*(\d+)\s*[.:)–-]\s*(.*)$', re.I)
OPTION = re.compile(r'^([A-Fa-f])\s*[.:)]\s*(.*)$')
KEY = re.compile(r'\bCâu\s*(\d+)\s*[.:]?\s*([A-D])\b', re.I)


def clean(text):
    return unicodedata.normalize('NFC', ' '.join(text.split()))


def extract(path, older):
    questions, keys = [], {}
    q = None
    chapter = 0
    in_key = False
    current = ''
    side = {}
    heading = False
    unparsed = []
    with pdfplumber.open(path) as document:
        for page in document.pages:
            number = page.page_number
            lines = page.extract_text_lines(x_tolerance=1.5, y_tolerance=3)
            for line in lines:
                text = clean(line['text'])
                if not text or text == str(number):
                    continue
                if not older and re.match(r'^CHƯƠNG\s+[1-6]\b', text):
                    chapter = int(re.search(r'\d', text)[0])
                    in_key, heading = False, True
                    continue
                if not older and re.match(r'^ĐÁP\s+ÁN\s+CHƯƠNG', text, re.I):
                    in_key = True
                    continue
                if in_key:
                    for n, letter in KEY.findall(text):
                        keys[(chapter, int(n))] = letter.upper()
                    continue
                match = QUESTION.match(text)
                if not match and not older and chapter == 5 and text.startswith('28. Đặc trưng'):
                    match = QUESTION.match('Câu ' + text)
                if match:
                    n = int(match[1])
                    q = {'id': ('s689-' if older else f's840-{chapter}-') + str(n),
                         'text': match[2], 'parts': {}, 'chapter': chapter,
                         'source': {'file': unicodedata.normalize('NFC', path.name), 'page': number, 'number': n}}
                    if chapter:
                        q['source']['chapter'] = chapter
                    questions.append(q)
                    current, side, heading = '', {}, False
                    continue
                if q is None or heading or re.fullmatch(r'\(?PHẦN\s+\d+\)?', text, re.I):
                    continue
                chars = sorted(line['chars'], key=lambda ch: ch['x0'])
                segments = [(line['x0'], text)]
                if older:
                    cuts = [0]
                    for i, ch in enumerate(chars[1:], 1):
                        gap = ch['x0'] - chars[i-1]['x1']
                        following = ''.join(c['text'] for c in chars[i:i+5])
                        if ch['x0'] > 200 and (gap > 13 or (gap > 0 and re.match(r'[cd][.)]', following))):
                            cuts.append(i)
                    cuts.append(len(chars))
                    segments = [
                        (chars[start]['x0'], clean(pdfplumber.utils.extract_text(chars[start:end], x_tolerance=1.5)))
                        for start, end in zip(cuts, cuts[1:]) if end > start
                    ]
                elif re.match(r'^[A-D]\s*[.)]', text):
                    marks = list(re.finditer(r'(?:^|\s)([A-D])\s*[.)](?=\s|[0-9])\s*', text))
                    if q['id'] == 's840-4-134' and text.startswith('C.'):
                        marks = marks[:2]
                    if len(marks) > 1 and all(ord(b[1]) > ord(a[1]) for a, b in zip(marks, marks[1:])):
                        segments = [(line['x0'], text[m.start():marks[i+1].start() if i+1 < len(marks) else None].strip()) for i,m in enumerate(marks)]
                for x, part in segments:
                    if not part:
                        continue
                    column = 1 if older and x > 200 else 0
                    m = OPTION.match(part)
                    if m:
                        current = m[1].upper()
                        side[column] = current
                        if current in q['parts']:
                            unparsed.append((q['id'], number, 'repeated option', part))
                            if not m[2]:
                                continue
                        q['parts'][current] = m[2]
                    elif older and column in side:
                        label = side[column]
                        q['parts'][label] = clean(q['parts'][label] + ' ' + part)
                    elif current:
                        q['parts'][current] = clean(q['parts'][current] + ' ' + part)
                    else:
                        q['text'] = clean(q['text'] + ' ' + part)
    repairs = {
        's689-194': {
            'text': 'Các công thức tính tỷ suất giá trị thặng dư dưới đây, công thức nào đúng?',
            'options': {
                'A': "m' = (m / v) x 100%",
                'B': "m' = (Thời gian lao động thặng dư / Thời gian lao động cần thiết) x 100 (%)",
                'C': "m' = (Lao động thặng dư / Lao động cần thiết) x 100 (%)",
                'D': 'Cả a, b và c',
            },
        },
        's689-364': {'options': {
            'A': 'Thương lượng', 'B': 'Thôn tính', 'C': 'Phân chia thị trường, nguồn nguyên liệu…',
            'D': 'Độc chiếm nguồn nguyên liệu, sức lao động…',
        }},
        's689-379': {'options': {
            'A': 'Giá cả độc quyền cao > giá trị', 'B': 'Giá cả độc quyền thấp < giá trị',
            'C': 'Giá cả độc quyền thoát ly giá trị', 'D': 'Giá cả độc quyền vẫn dựa trên cơ sở giá trị',
        }},
        's689-537': {'options': {'C': 'Các quỹ dự trữ quốc gia, quỹ bảo hiểm nhà nước.'}},
        's689-555': {'options': {'C': 'Vai trò chủ đạo của kinh tế nhà nước.'}},
    }
    for q in questions:
        repair = repairs.get(q['id'], {})
        q['text'] = repair.get('text', q['text'])
        q['parts'].update(repair.get('options', {}))
        q['key'] = keys.get((q['chapter'], q['source']['number']))
    print(path.name, 'pages', number, 'counts', Counter(q['chapter'] for q in questions), 'keys',len(keys), 'issues',len(unparsed))
    return questions, unparsed


def extract_700(path):
    questions, keys = [], {}
    question = None
    current = None
    in_key = False
    with pdfplumber.open(path) as document:
        for page in document.pages:
            for line in page.extract_text_lines(x_tolerance=0.7):
                text = clean(line['text'])
                if not text or text == str(page.page_number):
                    continue
                if text.startswith('ĐÁP ÁN'):
                    in_key = True
                    continue
                if in_key:
                    for number, letter in re.findall(r'\b(\d+)\.\s*([A-D])\b', text):
                        number = int(number)
                        assert number not in keys, number
                        keys[number] = letter
                    continue
                match = QUESTION.match(text)
                if match:
                    number = int(match[1])
                    question = {
                        'id': f's700-{number}', 'text': match[2], 'parts': {}, 'chapter': 0,
                        'source': {'file': unicodedata.normalize('NFC', path.name), 'page': page.page_number,
                                   'number': number},
                    }
                    questions.append(question)
                    current = None
                elif question is not None:
                    option = OPTION.match(text) if line['x0'] > 65 else None
                    if option:
                        current = option[1].upper()
                        assert current not in question['parts'], (question['id'], current)
                        question['parts'][current] = option[2]
                    elif current:
                        question['parts'][current] = clean(question['parts'][current] + ' ' + text)
                    else:
                        question['text'] = clean(question['text'] + ' ' + text)
    assert [q['source']['number'] for q in questions] == list(range(1, 701))
    assert set(keys) == set(range(1, 701))
    for q in questions:
        q['key'] = keys[q['source']['number']]
        if q['id'] == 's700-287':
            # The PDF draws the overbar separately instead of encoding it as text.
            assert q['parts']['D'] == 'k + p'
            q['parts']['D'] = 'k + p̄'
        if q['id'] == 's700-372':
            q['parts']['D'] = q['parts']['D'].replace('̸=', '≠')
    print(path.name, 'questions', len(questions), 'keys', len(keys))
    return questions


if __name__ == '__main__':
    output = Path('/tmp/ktct-work')
    output.mkdir(exist_ok=True)
    source = []
    issues = []
    for path in FILES:
        if path.name.startswith('700-'):
            source.extend(extract_700(path))
            continue
        questions, warnings = extract(path, path.name.startswith('689'))
        source.extend(questions)
        issues.extend(warnings)
    (output / 'extracted.json').write_text(json.dumps(source, ensure_ascii=False, indent=2))
    (output / 'parse-issues.json').write_text(json.dumps(issues, ensure_ascii=False, indent=2))
