import type { Question, Source } from './quiz'

export function sourceCode(source: Source) {
  if (source.file.startsWith('700-')) return `700-${source.number}`
  if (source.chapter) return `840-${source.chapter}-${source.number}`
  return `689-${source.number}`
}

export function QuestionSources({ question }: { question: Pick<Question, 'sources' | 'sourceAnswers'> }) {
  return <details className="sources">
    <summary>Nguồn câu hỏi</summary>
    {question.sources.map(source => {
      const code = sourceCode(source)
      const mark = question.sourceAnswers?.find(entry => sourceCode(entry.source) === code)
      return <div key={code}>
        <div>{source.file} · trang {source.page}{source.chapter ? ' · chương ' + source.chapter : ''} · câu {source.number}</div>
        {mark && <small>Đáp án ghi trong PDF · {mark.letter}{mark.option && ` · ${mark.option}`}</small>}
      </div>
    })}
  </details>
}
