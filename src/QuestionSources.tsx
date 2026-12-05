import { questionSourceId, type Question, type Source } from './quiz'

export function sourceCode(source: Source) {
  const id = questionSourceId(source)
  return id === '840' ? `${id}-${source.chapter}-${source.number}` : `${id}-${source.number}`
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
