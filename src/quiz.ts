import bank from './data/questions.json'
import focusBank from './data/focus-questions.json'
import status from './data/status.json'

export const chapters = [
  'Đối tượng, phương pháp nghiên cứu và chức năng của kinh tế chính trị Mác – Lênin',
  'Hàng hóa, thị trường và vai trò của các chủ thể tham gia thị trường',
  'Giá trị thặng dư trong nền kinh tế thị trường',
  'Cạnh tranh và độc quyền trong nền kinh tế thị trường',
  'Kinh tế thị trường định hướng xã hội chủ nghĩa và các quan hệ lợi ích kinh tế ở Việt Nam',
  'Công nghiệp hóa, hiện đại hóa và hội nhập kinh tế quốc tế của Việt Nam',
]

export type Source = { file: string; page: number; number: number; chapter?: number; part?: number }
export type Question = {
  id: string; text: string; options: string[]; chapter: number; answer: number
  explanation: string; answerOrigin: 'source' | 'inferred' | 'verified'; sources: Source[]
  sourceAnswers?: Array<{ source: Source; letter: string; option?: string }>
  verification?: { reference: string; originalAnswer?: string; previousInference?: string }
}
export const questions: Question[] = bank as Question[]
export const dataStatus = status
export const byId = new Map(questions.map(q => [q.id, q]))
const sourceIds = ['840', '689', '700'] as const
export type SourceId = typeof sourceIds[number]

export function questionSourceId(source: Source): SourceId {
  if (source.file.startsWith('700-')) return '700'
  return source.chapter ? '840' : '689'
}

export const chapterSources = sourceIds.map(id => {
  const ordered = questions.flatMap(question => {
    const numbers = question.sources.filter(source => questionSourceId(source) === id).map(source => source.number)
    return numbers.length ? [{ question, number: Math.min(...numbers) }] : []
  }).sort((a, b) => a.number - b.number)

  return {
    id,
    label: `PDF ${id} câu`,
    size: ordered.length,
    chapters: chapters.map((_, index) => ordered.filter(({ question }) => question.chapter === index + 1)
      .map(({ question }) => question.id)),
  }
})

export const focusQuestionIds = focusBank.filter(id => byId.has(id))
export const letters = ['A', 'B', 'C', 'D', 'E', 'F']
export type Mode = 'practice' | 'exam'
export type Kind = 'chapter' | 'focus' | 'mixed' | 'wrong'
export type Wrong = { count: number; mastered: boolean }
export type Attempt = {
  ids: string[]; title: string; kind: Kind; mode: Mode
  answers: Record<string, number>; marked: string[]; index: number; submitted: boolean
  removedQuestions?: number
}
export type State = { active: Attempt | null; wrong: Record<string, Wrong>; chapterSource?: SourceId }
const storageKey = 'ktct-quiz-v1'

export function restore(): State {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as State | null
    if (!saved || typeof saved.wrong !== 'object' || !saved.wrong) return { active: null, wrong: {} }
    const wrong = Object.fromEntries(Object.entries(saved.wrong).filter(([id]) => byId.has(id)))
    const retainedState = { wrong, chapterSource: saved.chapterSource }
    const active = saved.active
    if (!active?.ids.length || active.index < 0 || active.index >= active.ids.length) {
      return { ...retainedState, active: null }
    }
    const ids = active.ids.filter(id => byId.has(id))
    if (!ids.length) return { ...retainedState, active: null }
    if (ids.length === active.ids.length) return { ...retainedState, active }

    const retained = new Set(ids)
    const index = active.ids.slice(0, active.index).filter(id => retained.has(id)).length
    return {
      ...retainedState,
      active: {
        ...active,
        ids,
        index: Math.min(index, ids.length - 1),
        answers: Object.fromEntries(Object.entries(active.answers).filter(([id]) => retained.has(id))),
        marked: active.marked.filter(id => retained.has(id)),
        removedQuestions: (active.removedQuestions ?? 0) + active.ids.length - ids.length,
      },
    }
  } catch {
    return { active: null, wrong: {} }
  }
}

export function persist(state: State) {
  localStorage.setItem(storageKey, JSON.stringify(state))
}

export function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1))
    ;[result[index], result[other]] = [result[other], result[index]]
  }
  return result
}

export function fresh(ids: string[], title: string, kind: Kind, mode: Mode): Attempt {
  return { ids, title, kind, mode, answers: {}, marked: [], index: 0, submitted: false }
}

function record(wrong: State['wrong'], id: string, answer: number) {
  const previous = wrong[id]
  if (answer !== byId.get(id)!.answer) wrong[id] = { count: (previous?.count ?? 0) + 1, mastered: false }
  else if (previous) wrong[id] = { ...previous, mastered: true }
}

export function choose(state: State, id: string, answer: number): State {
  const active = state.active
  if (!active || active.submitted || (active.mode === 'practice' && id in active.answers)) return state
  const wrong = { ...state.wrong }
  if (active.mode === 'practice') record(wrong, id, answer)
  return { ...state, active: { ...active, answers: { ...active.answers, [id]: answer } }, wrong }
}

export function submit(state: State): State {
  const active = state.active
  if (!active || active.submitted) return state
  const wrong = { ...state.wrong }
  if (active.mode === 'exam') {
    for (const [id, answer] of Object.entries(active.answers)) record(wrong, id, answer)
  }
  return { ...state, active: { ...active, submitted: true }, wrong }
}

export function outcome(id: string, answers: Attempt['answers']) {
  if (!(id in answers)) return 'blank'
  return byId.get(id)!.answer === answers[id] ? 'right' : 'wrong'
}

export function totals(ids: string[], answers: Attempt['answers']) {
  const counts = { right: 0, wrong: 0, blank: 0 }
  for (const id of ids) counts[outcome(id, answers)]++
  return counts
}
