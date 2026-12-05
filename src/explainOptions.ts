import feedback from './data/option-feedback.json'
import { letters, questions, type Question } from './quiz'

const reviewedById: Readonly<Record<string, Readonly<Record<string, string>>>> = feedback.reviewed
const clean = (value: string) => value.trim().replace(/[.…]+$/u, '')
const quoted = (value: string) => `“${clean(value)}”`
const normalized = (value: string) => clean(value).normalize('NFC').toLocaleLowerCase('vi')
  .replace(/hoá/g, 'hóa').replace(/hoà/g, 'hòa').replace(/tỷ/g, 'tỉ')
  .replace(/luỹ/g, 'lũy').replace(/thuỷ/g, 'thủy')
  .replace(/\s+/g, ' ')
const names = (indices: number[]) => indices.map(index => letters[index]).join(', ')
const definitions = new Map(feedback.concepts.flatMap(({ names, description }) =>
  names.map(name => [normalized(name), description] as const)))

function optionGroup(option: string, index: number, length: number) {
  const value = normalized(option)
  const listed = value.match(/^(?:cả\s+)?([a-f](?:(?:\s*,\s*(?:và\s+)?|\s+và\s+)[a-f])+)(?:\s+(?:đều\s+)?(đúng|sai|không đúng))?$/u)
  const all = value.match(/^tất cả(?: các (?:ý|phương án)(?: trên)?)?(?: đều)?(?: (đúng|sai|không đúng))?$/u)
  if (!listed && !all) return
  const indices = listed
    ? Array.from(listed[1].matchAll(/\b([a-f])\b/g), match => letters.indexOf(match[1].toUpperCase()))
    : Array.from({ length }, (_, i) => i).filter(i => i !== index)
  if (indices.length < 2 || indices.some(i => i === index || i < 0 || i >= length)) return
  return { indices, rejectsAll: Boolean((listed?.[2] ?? all?.[1])?.match(/sai|không đúng/)) }
}

function explainGroup(q: Question, index: number, negative: boolean) {
  const group = optionGroup(q.options[index], index, q.options.length)
  const expected = optionGroup(q.options[q.answer], q.answer, q.options.length)
  if (expected?.indices.includes(index)) {
    const others = expected.indices.filter(i => i !== index)
    return expected.rejectsAll && !negative
      ? `Đây là một trong các nhận định được bác bỏ theo lời giải. Kết luận ở ${letters[q.answer]} bao quát cả ${names(others)}.`
      : `Phương án chỉ nêu một ý. Đáp án tổng hợp còn xét ${names(others)}, nên chọn riêng ${letters[index]} sẽ thiếu ý.`
  }
  if (!group) return
  if (!negative && group.rejectsAll && group.indices.includes(q.answer)) {
    return `Kết luận “đều sai” loại luôn ${letters[q.answer]}, trong khi ${letters[q.answer]} phù hợp với căn cứ ở lời giải.`
  }
  if (expected) {
    const missing = expected.indices.filter(i => !group.indices.includes(i))
    const extra = group.indices.filter(i => !expected.indices.includes(i))
    const differences = [
      missing.length && `thiếu ${names(missing)}`,
      extra.length && `đưa thêm ${names(extra)}`,
      expected.rejectsAll !== group.rejectsAll && 'đổi kết luận về tính đúng sai của các ý',
    ].filter(Boolean)
    if (differences.length) return `Tổ hợp này ${differences.join(' và ')} khi đối chiếu với kết luận ở lời giải.`
  }
  if (group.indices.includes(q.answer)) {
    const extra = group.indices.filter(i => i !== q.answer)
    return `Tổ hợp ghép thêm ${names(extra)}. Chỉ ${letters[q.answer]} đáp ứng yêu cầu chọn của đề theo lời giải.`
  }
  return `Tổ hợp ${names(group.indices)} bỏ qua nhận định quyết định ở ${letters[q.answer]}.`
}

function numberedParts(value: string) {
  return new Map(Array.from(value.matchAll(/\((\d+)\)\s*([^(]+)/gu), match =>
    [match[1], clean(match[2].replace(/[,;\s]+$/u, ''))] as const))
}

function explainBlanks(option: string, answer: string) {
  const expected = numberedParts(answer)
  const given = numberedParts(option)
  if (expected.size < 2 || given.size !== expected.size) return
  const changes = []
  for (const [number, value] of expected) {
    const actual = given.get(number)
    if (!actual) return
    if (normalized(actual) !== normalized(value)) {
      changes.push(`Ô (${number}) cần ${quoted(value)}, phương án điền ${quoted(actual)}.`)
    }
  }
  return changes.length ? changes.join(' ') : undefined
}

function comparison(option: string, answer: string, negative: boolean, stem: string) {
  const description = definitions.get(normalized(option))
  const expectedDescription = definitions.get(normalized(answer))
  if (description && description !== expectedDescription) {
    return description + (negative
      ? ` Đề hỏi ý không phù hợp theo lời giải, ở đây là ${quoted(answer)}.`
      : expectedDescription
        ? ` ${expectedDescription}`
        : ` Đối chiếu với ý được hỏi trong lời giải, ${quoted(answer)}.`)
  }
  if (negative) {
    return `Đề yêu cầu chọn ngoại lệ hoặc nhận định sai. Theo lời giải, ý cần loại là ${quoted(answer)}. Phương án này nêu ${quoted(option)}.`
  }
  if (/năm (?:nào|bao nhiêu)|vào năm|mốc năm/u.test(normalized(stem)) &&
    /^[12]\d{3}$/u.test(clean(option)) && /^[12]\d{3}$/u.test(clean(answer))) {
    const direction = Number(clean(option)) < Number(clean(answer)) ? 'trước' : 'sau'
    return `Năm ${clean(option)} nằm ${direction} mốc ${clean(answer)} của sự kiện được hỏi.`
  }

  const words = (text: string) => clean(text).split(/\s+/u)
  const given = words(option)
  const expected = words(answer)
  let start = 0
  const equal = (left: string, right: string) => normalized(left) === normalized(right)
  while (start < Math.min(given.length, expected.length) && equal(given[start], expected[start])) start++
  let end = 0
  while (end < Math.min(given.length, expected.length) - start &&
    equal(given[given.length - 1 - end], expected[expected.length - 1 - end])) end++
  if (start || end) {
    const actualPart = given.slice(start, given.length - end).join(' ')
    const expectedPart = expected.slice(start, expected.length - end).join(' ')
    if (!actualPart && expectedPart) return `Phương án thiếu phần ${quoted(expectedPart)}, cần có để diễn đạt đầy đủ ý trong lời giải.`
    if (!expectedPart && actualPart) return `Phương án thêm ${quoted(actualPart)}, làm thay đổi ý được nêu trong lời giải.`
    if (actualPart && expectedPart) return `Điểm khác nằm ở ${quoted(actualPart)}. Cụm phù hợp với câu hỏi là ${quoted(expectedPart)}.`
  }
  return `Phương án nêu ${quoted(option)}. Đối chiếu với căn cứ trong lời giải, nội dung được hỏi là ${quoted(answer)}.`
}

const optionKey = (value: string) => normalized(value).replace(/[?:]+$/u, '').trim()

function questionKey(q: Question) {
  const stem = optionKey(q.text).replace(/^chọn (?:phương án|ý|đáp án) đúng(?: nhất)?[,:]?\s*:?\s*/u, '')
  const options = q.options.map(optionKey)
  // Letter combinations refer to the original order, so keep that order in the key.
  if (!q.options.some((option, i) => optionGroup(option, i, q.options.length))) options.sort()
  return JSON.stringify([stem, optionKey(q.options[q.answer]), options])
}

const equivalentFeedback = new Map(questions.flatMap(q => {
  const reasons = reviewedById[q.id]
  if (!reasons) return []
  return [[questionKey(q), new Map(Object.entries(reasons).map(([option, reason]) => [optionKey(option), reason]))] as const]
}))

export function optionFeedback(q: Question) {
  const negative = /(?:nào|đâu|đây|đều|là|biểu hiện|nhận xét|phương án|ý kiến)\s+(?:không\s+(?:phải|đúng|thuộc|thể hiện|bao gồm|có|liên quan|được|ảnh hưởng|phản ánh|phụ thuộc|quyết định)|sai)\b|(?:ngoại lệ|chọn (?:ý|phương án|đáp án) sai)\b/iu.test(q.text)
  const answer = q.options[q.answer]
  const reviewedReasons = reviewedById[q.id]
  const equivalent = reviewedReasons ? undefined : equivalentFeedback.get(questionKey(q))
  return q.options.flatMap((option, index) => {
    if (index === q.answer) return []
    const explanation = reviewedReasons?.[option] ?? equivalent?.get(optionKey(option)) ??
      explainGroup(q, index, negative) ?? explainBlanks(option, answer) ?? comparison(option, answer, negative, q.text)
    return [{ index, explanation }]
  })
}
