import { optionFeedback } from './explainOptions'
import { letters, type Question } from './quiz'

export function OptionFeedback({ question }: { question: Question }) {
  const reasons = optionFeedback(question)
  const missing = reasons.filter(reason => !reason.explanation)
  const explained = reasons.filter(reason => reason.explanation)
  return <div className="option-feedback">
    <h4>Phân tích các phương án còn lại</h4>
    {explained.length > 0 && <ul>{explained.map(({ index, explanation }) =>
      <li key={index}><strong>{letters[index]}.</strong> {explanation}</li>
    )}</ul>}
    {missing.length > 0 && <small>
      Chưa có phân tích nội dung cho {missing.length > 1 ? 'các phương án' : 'phương án'} {missing.map(({ index }) => letters[index]).join(', ')}.
    </small>}
  </div>
}
