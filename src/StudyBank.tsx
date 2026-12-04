import { useState } from 'react'
import review from '../materials-review.json'
import { chapters, letters, questions, type Question } from './quiz'

type ReviewQuestion = Omit<Question, 'answer' | 'explanation' | 'answerOrigin'> & {
  answer: null
  reviewReasons: string[]
}
type Entry = Question | ReviewQuestion
type Filter = 'all' | 'confirmed' | 'pending'

const count = new Intl.NumberFormat('vi-VN')
const pageSize = 30
const entries: Entry[] = [...questions, ...review].sort((a, b) =>
  a.chapter - b.chapter || a.id.localeCompare(b.id, 'vi', { numeric: true }))

function searchable(text: string) {
  return text.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
}

const index = entries.map(q => ({
  q,
  terms: searchable([q.text, ...q.options].join(' ')),
  ids: [q.id.slice(1), ...q.sources.map(source =>
    source.chapter ? `840-${source.chapter}-${source.number}` : `689-${source.number}`)],
}))

export function StudyBank({ onBack }: { onBack: () => void }) {
  const [search, setSearch] = useState('')
  const [chapter, setChapter] = useState(0)
  const [filter, setFilter] = useState<Filter>('all')
  const [page, setPage] = useState(1)
  const terms = searchable(search).trim().split(/\s+/).filter(Boolean)
  const id = searchable(search).trim().match(/^s?((?:840-[1-6]|689)-\d+)$/)?.[1]
  const matches = index.filter(({ q, terms: indexed, ids }) =>
    (!chapter || q.chapter === chapter) &&
    (filter === 'all' || (filter === 'confirmed') === (q.answer !== null)) &&
    (id ? ids.includes(id) : terms.every(term => indexed.includes(term))))
  const pages = Math.ceil(matches.length / pageSize)

  function changePage(next: number) {
    setPage(next)
    document.getElementById('study-results')?.focus()
  }

  return <>
    <button className="quiet back" onClick={onBack}>Trang chủ</button>
    <h1>Tra cứu câu hỏi</h1>
    <p className="subtitle">{count.format(entries.length)} câu · {count.format(questions.length)} có đáp án · {count.format(review.length)} cần xác minh</p>
    <div className="panel study-filters">
      <label className="field">Tìm theo nội dung hoặc mã câu
        <input type="search" value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} />
      </label>
      <div className="field">
        <label htmlFor="study-chapter">Chương</label>
        <select id="study-chapter" value={chapter} onChange={e => { setChapter(Number(e.target.value)); setPage(1) }}>
          <option value={0}>Tất cả các chương</option>
          {chapters.map((title, i) => <option key={title} value={i + 1}>Chương {i + 1} · {title}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="study-filter">Trạng thái</label>
        <select id="study-filter" value={filter} onChange={e => { setFilter(e.target.value as Filter); setPage(1) }}>
          <option value="all">Tất cả</option>
          <option value="confirmed">Có đáp án</option>
          <option value="pending">Cần xác minh</option>
        </select>
      </div>
    </div>
    <p className="study-results" id="study-results" role="status" tabIndex={-1}>
      {matches.length ? `${count.format(matches.length)} câu · Trang ${page}/${pages}` : 'Không có câu hỏi phù hợp.'}
    </p>
    {pages > 1 && <nav className="study-pagination" aria-label="Trang kết quả">
      <button className="quiet" disabled={page === 1} onClick={() => changePage(page - 1)}>Trang trước</button>
      <button className="quiet" disabled={page === pages} onClick={() => changePage(page + 1)}>Trang sau</button>
    </nav>}
    <div className="study-list">
      {matches.slice((page - 1) * pageSize, page * pageSize).map(({ q }) =>
        <details key={q.id} className="panel study-entry">
          <summary><span className="study-id">{q.id} · Chương {q.chapter} · {q.answer === null ? 'Cần xác minh' : 'Có đáp án'}</span>
            <span>{q.text}</span></summary>
          <div className="options">{q.options.map((option, i) =>
            <div key={i} className={i === q.answer ? 'option right' : 'option'}>
              <span className="letter">{letters[i]}</span><span>{option}</span>
            </div>)}</div>
          <div className="explanation">
            {q.answer === null ? <>
              <h4>Lý do cần xác minh</h4>
              {q.reviewReasons.map(reason => <p key={reason}>{reason}</p>)}
            </> : <>
              <h4>Đáp án {letters[q.answer]} · Lời giải</h4>
              <p>{q.explanation}</p>
              <small>{q.answerOrigin === 'verified' ? 'Đáp án đã đối chiếu' : 'Đáp án theo tài liệu'}</small>
            </>}
            {q.verification && <small>Căn cứ · {q.verification.reference}</small>}
            {q.verification?.originalAnswer && <small>Khóa đáp án gốc · {q.verification.originalAnswer}</small>}
            <details className="sources"><summary>Nguồn câu hỏi</summary>
              {q.sources.map(source => <div key={JSON.stringify(source)}>
                {source.file} · trang {source.page}{source.chapter ? ' · chương ' + source.chapter : ''} · câu {source.number}
              </div>)}
            </details>
          </div>
        </details>)}
    </div>
  </>
}
