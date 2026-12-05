import feedback from './data/option-feedback.json'
import type { Question } from './quiz'

const reviewed: Readonly<Record<string, Readonly<Record<string, string>>>> = feedback

export function optionFeedback(question: Question) {
  const reasons = reviewed[question.id]
  return question.options.flatMap((option, index) => index === question.answer ? [] : [{
    index,
    explanation: reasons?.[option],
  }])
}
