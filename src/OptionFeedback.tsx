import { optionFeedback } from './explainOptions'
import { letters, type Question } from './quiz'

export function OptionFeedback({ question }: { question: Question }) {
  return <div className="option-feedback">
    <h4>Vì sao không chọn các phương án còn lại?</h4>
    <ul>{optionFeedback(question).map(({ index, explanation }) =>
      <li key={index}><strong>{letters[index]}.</strong> {explanation}</li>
    )}</ul>
  </div>
}
