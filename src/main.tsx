import { useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  byId, chapterSources, chapters, choose, dataStatus, focusQuestionIds, fresh, letters, outcome, persist, questions,
  restore, shuffle, submit, totals, type Attempt, type Kind, type Mode, type Question, type SourceId, type State,
} from './quiz'
import { OptionFeedback } from './OptionFeedback'
import { QuestionSources } from './QuestionSources'
import { StudyBank } from './StudyBank'
import './styles.css'

const modeNames = { practice: 'Luyện tập', exam: 'Thi thử' }
const count = new Intl.NumberFormat('vi-VN')
const decimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const focusByChapter = chapters.map((_, index) => focusQuestionIds.filter(id => byId.get(id)?.chapter === index + 1))
const focusTitle = 'Ôn trọng tâm'
type View = 'home' | 'study' | 'setup' | 'quiz' | 'results'
type Filter = 'all' | ReturnType<typeof outcome>

function Icon({ name }: { name: 'book' | 'clock' | 'retry' | 'flag' | 'play' | 'grid' }) {
  const paths = {
    book: 'M3 5.5A4.5 4.5 0 0 1 7 5c2 0 3 .5 5 2 2-1.5 3-2 5-2a4.5 4.5 0 0 1 4 .5v13a5 5 0 0 0-4-.5c-2 0-3 .5-5 2-2-1.5-3-2-5-2a5 5 0 0 0-4 .5z M12 7v13',
    clock: 'M12 8v4l2.5 2.5 M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    retry: 'M4 11a8 8 0 1 1 2 6 M4 5v6h6 M12 8v4l2 2',
    flag: 'M5 21V4m0 1c5-4 9 3 14-1v11c-5 4-9-3-14 1',
    play: 'm9 5 11 7-11 7z',
    grid: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
  }
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}

function App() {
  const [state, setState] = useState(restore)
  const stateRef = useRef(state)
  const [view, setView] = useState<View>('home')
  const [kind, setKind] = useState<Kind>('chapter')
  const [chapter, setChapter] = useState(1)
  const [mode, setMode] = useState<Mode>('practice')
  const [order, setOrder] = useState('ordered')
  const [wrongChapter, setWrongChapter] = useState(0)
  const [mastery, setMastery] = useState('all')
  const [filter, setFilter] = useState<Filter>('all')
  const [storageError, setStorageError] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const [confirmation, setConfirmation] = useState<'submit' | 'replace' | null>(null)
  const pending = useRef<Attempt | null>(null)
  const active = state.active
  const wrongEntries = Object.entries(state.wrong)
  const filteredWrong = wrongEntries.filter(([id, entry]) =>
    (!wrongChapter || byId.get(id)!.chapter === wrongChapter) &&
    (mastery === 'all' || entry.mastered === (mastery === 'mastered')))
  const chapterSource = chapterSources.find(source => source.size && source.id === state.chapterSource) ?? chapterSources[0]
  const chapterIds = chapterSource.chapters[chapter - 1] ?? []
  const focusIds = focusByChapter[chapter - 1] ?? focusQuestionIds
  const focusAllChapters = active?.kind === 'focus' && active.title === focusTitle
  const setupDetails = {
    chapter: { title: `Chương ${chapter}`, size: chapterIds.length },
    focus: { title: focusTitle, size: focusIds.length },
    mixed: { title: 'Thi thử tổng hợp', size: questions.length },
    wrong: { title: 'Ôn tập câu sai', size: filteredWrong.length },
  }[kind]

  function update(next: State) {
    stateRef.current = next
    setState(next)
    try { persist(next); setStorageError(false) } catch { setStorageError(true) }
  }
  function go(next: View) {
    setView(next)
    window.scrollTo(0, 0)
  }
  function setup(next: Kind, selected = 1) {
    setKind(next)
    setChapter(selected)
    setMode(next === 'mixed' ? 'exam' : 'practice')
    setOrder('ordered')
    setWrongChapter(0)
    setMastery('all')
    go('setup')
  }
  function launch(attempt: Attempt) {
    update({ ...stateRef.current, active: attempt })
    setFilter('all')
    setMobileNav(false)
    go('quiz')
  }
  function requestStart(attempt: Attempt) {
    const previous = stateRef.current.active
    if (previous && !previous.submitted) {
      pending.current = attempt
      setConfirmation('replace')
    } else launch(attempt)
  }
  function start() {
    let title = setupDetails.title
    let ids: string[]
    switch (kind) {
      case 'focus':
        if (chapter) title = `${title} · Chương ${chapter}`
        ids = focusIds
        break
      case 'chapter':
        title = `${title} · ${chapterSource.label}`
        ids = chapterIds
        break
      case 'mixed':
        title = 'Đề tổng hợp'
        ids = shuffle(questions).slice(0, 40).map(q => q.id)
        break
      case 'wrong':
        ids = [...filteredWrong].sort((a, b) => order === 'frequent' ? b[1].count - a[1].count : 0).map(([id]) => id)
        break
    }
    if (!ids.length || (kind === 'mixed' && ids.length < 40)) return
    requestStart(fresh(order === 'random' && kind !== 'mixed' ? shuffle(ids) : ids, title, kind, mode))
  }
  function patchAttempt(patch: Partial<Attempt>) {
    const current = stateRef.current
    if (current.active) update({ ...current, active: { ...current.active, ...patch } })
  }
  function move(index: number) {
    patchAttempt({ index })
    setMobileNav(false)
    document.getElementById('question-heading')?.scrollIntoView({ block: 'nearest' })
  }
  function confirm() {
    if (confirmation === 'submit') {
      update(submit(stateRef.current))
      setFilter('all')
      go('results')
    } else if (pending.current) launch(pending.current)
    pending.current = null
    setConfirmation(null)
  }
  function retry(ids: string[], nextKind: Kind, title: string) {
    if (ids.length && active) launch(fresh(ids, title, nextKind, active.mode))
  }
  function removeWrong(id: string) {
    const wrong = { ...stateRef.current.wrong }
    delete wrong[id]
    update({ ...stateRef.current, wrong })
  }

  function sourcePicker() {
    return <label className="field">Nguồn đề
      <select value={chapterSource.id} onChange={e => update({ ...stateRef.current, chapterSource: e.target.value as SourceId })}>
        {chapterSources.map(source => <option key={source.id} value={source.id} disabled={!source.size}>{source.label}</option>)}
      </select>
    </label>
  }

  function options(q: Question, selected: number | undefined, reveal: boolean, locked: boolean, onChoose?: (index: number) => void) {
    return <div className="options">{q.options.map((option, index) => {
      const isSelected = index === selected
      const result = reveal && index === q.answer ? 'right' : reveal && isSelected ? 'wrong' : isSelected ? 'selected' : ''
      const label = result === 'right' ? 'Đáp án đúng' : result === 'wrong' ? 'Bạn chọn · Sai' : isSelected && !reveal ? 'Bạn chọn' : ''
      const contents = <><span className="letter">{letters[index]}</span><span>{option}</span>{label && <small className="option-label">{label}</small>}</>
      return onChoose
        ? <button type="button" key={index} className={'option ' + result} disabled={locked} aria-pressed={isSelected} onClick={() => onChoose(index)}>{contents}</button>
        : <div key={index} className={'option ' + result}>{contents}</div>
    })}</div>
  }

  function explanation(q: Question, selected?: number) {
    return <div className="explanation">
      <strong>{selected === undefined ? 'Bạn chưa trả lời' : selected === q.answer ? 'Bạn trả lời đúng' : 'Bạn trả lời sai'}</strong>
      <h4>Lời giải thích · Đáp án {letters[q.answer]}</h4>
      <p>{q.explanation}</p>
      <OptionFeedback question={q} />
      <small>{q.answerOrigin === 'verified' ? 'Đáp án đã đối chiếu' : q.answerOrigin === 'inferred' ? 'Đáp án do AI suy luận' : 'Đáp án theo tài liệu'}</small>
      {q.verification && <small>Đối chiếu · {q.verification.reference}</small>}
      {q.verification?.originalAnswer && <small>Đáp án ghi trong tài liệu gốc · {q.verification.originalAnswer}</small>}
      {q.verification?.previousInference && <small>Đáp án suy luận trước khi rà soát · {q.verification.previousInference}</small>}
      <QuestionSources question={q} />
    </div>
  }

  let content: ReactNode
  if (view === 'home') {
    content = <>
      <section className="hero">
        <div className="hero-kicker"><Icon name="book" /> Ôn thi cuối kỳ</div>
        <h1>Kinh tế chính trị<br />Mác – Lênin</h1>
        <p>Luyện tập theo chương, làm đề tổng hợp và ôn lại những câu bạn từng trả lời sai.</p>
        <div className="hero-stats"><span><strong>6</strong> chương</span><span><strong>{count.format(questions.length)}</strong> câu trong ngân hàng</span><span><strong>2</strong> chế độ</span></div>
        <button className="secondary hero-action" onClick={() => setup('focus', 0)}><Icon name="play" /> {focusTitle} · {focusQuestionIds.length} câu</button>
      </section>
      {active && <section className="resume panel"><div><strong>{active.submitted ? 'Bài vừa hoàn thành' : 'Bài đang làm'} · {active.title}</strong><p>{Object.keys(active.answers).length}/{active.ids.length} câu đã trả lời · {modeNames[active.mode]}</p></div><button className="primary" onClick={() => { setFilter('all'); go(active.submitted ? 'results' : 'quiz') }}>{active.submitted ? 'Xem kết quả' : 'Tiếp tục làm bài'}</button></section>}
      <section className="home-section">
        <div className="section-heading"><h2>Luyện tập theo chương</h2>{sourcePicker()}</div>
        <div className="chapter-grid">{chapters.map((title, index) => <button className="chapter-card" key={title} onClick={() => setup('chapter', index + 1)}>
          <span className="card-kicker">Chương {index + 1}</span>
          <strong>{title}</strong><span className="card-count">{count.format(chapterSource.chapters[index].length)} câu hỏi</span>
        </button>)}</div>
      </section>
      <section className="home-section"><div className="section-heading"><h2>Ôn tập tổng hợp</h2></div>
        <div className="special-grid">
          <button className="special-card" onClick={() => setup('mixed')}><span className="special-icon"><Icon name="clock" /></span><span><strong>Thi thử tổng hợp</strong><span>40 câu ngẫu nhiên từ cả 6 chương</span></span></button>
          <button className="special-card" onClick={() => setup('wrong')}><span className="special-icon"><Icon name="retry" /></span><span><strong>Ôn tập câu sai</strong><span>{wrongEntries.length} câu từng trả lời sai</span></span></button>
        </div>
      </section>
    </>
  } else if (view === 'study') {
    content = <StudyBank onBack={() => go('home')} />
  } else if (view === 'setup') {
    const available = setupDetails.size
    content = <>
      <button className="quiet back" onClick={() => go('home')}>Trang chủ</button>
      <h1>{setupDetails.title}</h1>
      {kind === 'chapter' && <><p className="subtitle">{chapters[chapter - 1]}</p>{sourcePicker()}</>}
      {kind === 'focus' && <p className="subtitle">{focusQuestionIds.length} câu đại diện cho kiến thức và dạng bài chính của 6 chương.</p>}
      {kind === 'wrong' && <div className="panel setup-panel">
        <h2>{wrongEntries.length} câu từng trả lời sai</h2>
        <div className="chapter-filters" aria-label="Lọc theo chương">
          {[0, 1, 2, 3, 4, 5, 6].map(n => <button className={wrongChapter === n ? 'pill chosen' : 'pill'} key={n} onClick={() => setWrongChapter(n)} aria-pressed={wrongChapter === n}>{n ? 'Chương ' + n : 'Tất cả'} · {n ? wrongEntries.filter(([id]) => byId.get(id)!.chapter === n).length : wrongEntries.length}</button>)}
        </div>
        <label className="field">Mức độ nắm vững
          <select value={mastery} onChange={e => setMastery(e.target.value)}><option value="all">Tất cả câu sai</option><option value="learning">Chưa nắm vững</option><option value="mastered">Đã nắm vững</option></select>
        </label>
      </div>}
      <section className="panel setup-panel"><h2>Chọn chế độ</h2>
        <div className="mode-grid">{(['practice', 'exam'] as const).map(value => <button key={value} className={'mode ' + (mode === value ? 'selected' : '')} aria-pressed={mode === value} onClick={() => setMode(value)}><strong>{modeNames[value]}</strong><span>{value === 'practice' ? 'Hiện đáp án ngay sau mỗi câu' : 'Hiện đáp án sau khi nộp bài'}</span></button>)}</div>
        {kind === 'focus' && <label className="field">Phạm vi ôn tập
          <select value={chapter} onChange={e => setChapter(Number(e.target.value))}>
            <option value={0}>Cả 6 chương · {focusQuestionIds.length} câu</option>
            {focusByChapter.map((ids, index) => <option key={index} value={index + 1} disabled={!ids.length}>Chương {index + 1} · {ids.length} câu</option>)}
          </select>
        </label>}
        {kind !== 'mixed' && <label className="field">Thứ tự câu hỏi
          <select value={order} onChange={e => setOrder(e.target.value)}><option value="ordered">Theo thứ tự</option><option value="random">Xáo trộn ngẫu nhiên</option>{kind === 'wrong' && <option value="frequent">Ưu tiên số lần sai nhiều nhất</option>}</select>
        </label>}
        <div className="setup-bottom"><p>{kind === 'mixed' && available < 40 ? 'Cần ít nhất 40 câu hợp lệ để tạo đề. Hiện có ' + available + ' câu.' : available ? count.format(kind === 'mixed' ? 40 : available) + ' câu hỏi' : 'Chưa có câu hỏi phù hợp.'}</p><button className="primary" disabled={!available || (kind === 'mixed' && available < 40)} onClick={start}><Icon name="play" /> Bắt đầu làm bài</button></div>
      </section>
      {kind === 'wrong' && filteredWrong.length > 0 && <section className="panel setup-panel"><h2>Danh sách câu sai</h2><ul className="wrong-list">
        {filteredWrong.map(([id, entry]) => <li key={id}><div><strong>{byId.get(id)!.text}</strong><p>Chương {byId.get(id)!.chapter} · Sai {entry.count} lần · {entry.mastered ? 'Đã nắm vững' : 'Chưa nắm vững'}</p></div><button className="quiet" onClick={() => removeWrong(id)} aria-label={'Xóa câu: ' + byId.get(id)!.text}>Xóa</button></li>)}
      </ul></section>}
    </>
  } else if (active && view === 'quiz') {
    const q = byId.get(active.ids[active.index])!
    const selected = active.answers[q.id] as number | undefined
    const reveal = active.mode === 'practice' && selected !== undefined
    const answered = Object.keys(active.answers).length
    const figures = active.mode === 'practice' ? totals(active.ids, active.answers) : null
    const marked = active.marked.includes(q.id)
    content = <>
      <div className="quiz-header"><div><button className="quiet back" onClick={() => go('home')}>Trang chủ</button><h1>{active.title}</h1>{(active.kind === 'chapter' || active.kind === 'focus') && <p className="subtitle">{focusAllChapters ? `Chương ${q.chapter} · ` : ''}{chapters[q.chapter - 1]}</p>}</div><span className="mode-badge">{modeNames[active.mode]}</span></div>
      <div className="progress-line"><span>{answered}/{active.ids.length} câu đã trả lời</span><progress value={answered} max={active.ids.length} aria-label="Tiến độ làm bài" /></div>
      <div className="quiz-grid">
        <section className="panel question-card">
          <div className="question-top"><strong>Câu {active.index + 1}/{active.ids.length}</strong>
            <button className={'quiet flag ' + (marked ? 'marked' : '')} aria-pressed={marked} onClick={() => patchAttempt({ marked: marked ? active.marked.filter(id => id !== q.id) : [...active.marked, q.id] })}><Icon name="flag" /> {marked ? 'Đã đánh dấu' : 'Đánh dấu xem lại'}</button>
          </div>
          <h2 id="question-heading">{q.text}</h2>
          {options(q, selected, reveal, reveal, answer => update(choose(stateRef.current, q.id, answer)))}
          {reveal && explanation(q, selected)}
          <div className="question-actions"><button className="secondary" disabled={active.index === 0} onClick={() => move(active.index - 1)}>Câu trước</button><button className="primary" disabled={active.index === active.ids.length - 1} onClick={() => move(active.index + 1)}>Câu tiếp theo</button></div>
        </section>
        <aside className={'panel navigator ' + (mobileNav ? 'nav-open' : '')}>
          <h2>Danh sách câu hỏi</h2>
          <button className="secondary mobile-toggle" onClick={() => setMobileNav(!mobileNav)} aria-expanded={mobileNav}><Icon name="grid" /> {mobileNav ? 'Thu gọn danh sách' : 'Mở danh sách câu hỏi'}</button>
          {figures && <div className="live-stats"><span className="ink-right">Đúng {figures.right}</span><span className="ink-wrong">Sai {figures.wrong}</span><span>Chưa làm {figures.blank}</span></div>}
          <div className="nav-body"><div className="question-numbers">{active.ids.map((id, index) => {
            const flag = active.marked.includes(id)
            const color = figures ? outcome(id, active.answers) : id in active.answers ? 'answered' : 'blank'
            return <button key={id} className={'question-number ' + color + (flag ? ' flagged' : '')} aria-current={index === active.index ? 'step' : undefined} aria-label={'Câu ' + (index + 1) + (color === 'right' ? ', đúng' : color === 'wrong' ? ', sai' : color === 'answered' ? ', đã trả lời' : ', chưa trả lời') + (flag ? ', cần xem lại' : '')} onClick={() => move(index)}>{index + 1}</button>
          })}</div><div className="legend"><span>□ Chưa trả lời</span><span className="answered-legend">■ Đã trả lời</span><span className="flag-legend">● Xem lại</span></div></div>
          <button className="primary submit" onClick={() => setConfirmation('submit')}>Nộp bài</button>
        </aside>
      </div>
    </>
  } else if (active && view === 'results') {
    const figures = totals(active.ids, active.answers)
    const total = active.ids.length
    const done = figures.right + figures.wrong
    const wrongIds = active.ids.filter(id => outcome(id, active.answers) === 'wrong')
    const filters = { all: 'Tất cả', right: 'Đúng', wrong: 'Sai', blank: 'Chưa trả lời' }
    const matching = active.ids.filter(id => filter === 'all' || outcome(id, active.answers) === filter)
    content = <>
      <button className="quiet back" onClick={() => go('home')}>Trang chủ</button>
      <h1>Kết quả · {active.title}</h1>
      <p className="subtitle">{modeNames[active.mode]}</p>
      <section className="panel result-summary"><div className="score"><strong>{decimal.format(figures.right / total * 10)}</strong><span>/ 10 điểm</span></div>
        <div className="result-stats">{[['Tổng số câu', total], ['Đúng', figures.right], ['Sai', figures.wrong], ['Chưa trả lời', figures.blank], ['Tỷ lệ chính xác', done ? decimal.format(figures.right / done * 100) + '%' : '0%']].map(([label, value]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
        <p>Tỷ lệ chính xác tính trên các câu đã trả lời.</p>
        <div className="result-actions"><button className="primary" disabled={!wrongIds.length} onClick={() => retry(wrongIds, 'wrong', 'Câu sai trong bài vừa làm')}>Làm lại các câu sai</button>
          <button className="secondary" onClick={() => retry(active.ids, active.kind, active.title)}>Làm lại đề này</button>
          {active.kind === 'mixed' && <button className="secondary" onClick={() => retry(shuffle(questions).slice(0, 40).map(q => q.id), 'mixed', 'Đề tổng hợp')}>Tạo đề ngẫu nhiên mới</button>}
          <button className="secondary" onClick={() => go('home')}>Về trang chủ</button>
        </div>
      </section>
      {(active.kind === 'mixed' || focusAllChapters) && <section className="panel setup-panel"><h2>Kết quả theo chương</h2><div className="table-wrap"><table><thead><tr><th>Chương</th><th>Đúng</th><th>Sai</th><th>Chưa trả lời</th></tr></thead><tbody>
        {chapters.map((title, index) => { const row = totals(active.ids.filter(id => byId.get(id)!.chapter === index + 1), active.answers); return <tr key={title}><th scope="row">Chương {index + 1}</th><td>{row.right}</td><td>{row.wrong}</td><td>{row.blank}</td></tr> })}
      </tbody></table></div></section>}
      <section className="review"><h2>Đáp án và lời giải</h2><div className="chapter-filters">{Object.entries(filters).map(([value, label]) => <button key={value} className={value === filter ? 'pill chosen' : 'pill'} aria-pressed={value === filter} onClick={() => setFilter(value as Filter)}>{label} · {value === 'all' ? total : figures[value as keyof typeof figures]}</button>)}</div>
      {matching.length ? matching.map(id => {
        const q = byId.get(id)!
        return <article className="panel question-card" key={id}><div className="question-top">Câu {active.ids.indexOf(id) + 1} · Chương {q.chapter}</div><h3>{q.text}</h3>{options(q, active.answers[id], true, true)}{explanation(q, active.answers[id])}</article>
      }) : <p>Không có câu hỏi phù hợp.</p>}</section>
    </>
  }

  return <>
    <header className="topbar"><div className="shell topbar-inner"><button className="brand" onClick={() => go('home')}><span className="brand-icon"><Icon name="book" /></span> KTCT Quiz</button><button className="quiet" onClick={() => go('study')}>Tra cứu câu hỏi</button></div></header>
    <main className={'shell ' + (view === 'setup' ? 'narrow' : '')}>
      {storageError && <p className="notice" role="alert">Trình duyệt không cho lưu dữ liệu. Tiến độ hiện tại sẽ mất nếu tải lại trang.</p>}
      {view === 'home' && (!dataStatus.processed || dataStatus.review > 0) && <p className="notice">{dataStatus.processed ? count.format(dataStatus.review) + ' câu đang chờ xác minh.' : 'Ngân hàng câu hỏi đang được xử lý. Số lượng hiển thị có thể thay đổi.'} {dataStatus.processed && <button className="quiet" onClick={() => go('study')}>Xem ngân hàng đầy đủ</button>}</p>}
      {(view === 'quiz' || view === 'results') && !!active?.removedQuestions && <p className="notice" role="status">Bản cập nhật ngân hàng câu hỏi đã loại {active.removedQuestions} câu khỏi bài đã lưu. Các câu trả lời còn lại vẫn được giữ.</p>}
      {content}
    </main>
    <footer className="shell footer">Kinh tế chính trị Mác – Lênin <span>Tiến độ được lưu trên thiết bị này</span></footer>
    {confirmation && <div className="dialog-backdrop"><section role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-text" className="panel dialog" onKeyDown={e => {
      if (e.key === 'Escape') setConfirmation(null)
      if (e.key === 'Tab') {
        const buttons = e.currentTarget.querySelectorAll('button')
        if (e.shiftKey && document.activeElement === buttons[0]) { e.preventDefault(); buttons[1].focus() }
        if (!e.shiftKey && document.activeElement === buttons[1]) { e.preventDefault(); buttons[0].focus() }
      }
    }}>
      <h2 id="confirm-title">{confirmation === 'submit' ? 'Xác nhận nộp bài' : 'Bắt đầu bài mới?'}</h2>
      <p id="confirm-text">{confirmation === 'submit' && active ? 'Bạn còn ' + (active.ids.length - Object.keys(active.answers).length) + ' câu chưa trả lời. Đáp án sẽ được khóa sau khi nộp.' : 'Bài đang làm sẽ được thay bằng bài mới.'}</p>
      <div className="result-actions"><button autoFocus className="secondary" onClick={() => setConfirmation(null)}>{confirmation === 'submit' ? 'Làm tiếp' : 'Hủy'}</button><button className="primary" onClick={confirm}>{confirmation === 'submit' ? 'Xác nhận nộp bài' : 'Bắt đầu bài mới'}</button></div>
    </section></div>}
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
