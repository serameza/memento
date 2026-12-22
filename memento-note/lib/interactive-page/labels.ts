/**
 * Interface strings of an interactive page (player controls, quiz, flashcards…).
 * They follow the language of the PAGE (like the article page), never the visitor's:
 * the server loads them with `getPageLabels(page.lang)`; client previews fetch them through
 * the `fetchPageLabels` server action. English is the fallback for any missing key.
 */
import { loadTranslations, type SupportedLanguage } from '@/lib/i18n/load-translations'
import { uiLanguageFor } from '@/lib/publish/article-language'

export const PAGE_LABEL_KEYS = [
  'overview',
  // narrated demo player
  'play',
  'pause',
  'previousStep',
  'nextStep',
  'previousAct',
  'nextAct',
  'resetAct',
  'speed',
  'stepOf',
  'demoUnavailable',
  // simulators
  'parameters',
  'results',
  'simulation',
  'animation',
  'simulatorUnavailable',
  'resetValues',
  'stepByStep',
  // quiz
  'quiz',
  'questionOf',
  'pickOne',
  'pickMany',
  'check',
  'correct',
  'incorrect',
  'explanation',
  'nextQuestion',
  'seeScore',
  'score',
  'retry',
  'rightAnswers',
  // flashcards
  'flashcards',
  'cardOf',
  'flipCard',
  'previousCard',
  'nextCard',
  'shuffle',
  'tapToFlip',
  // exercise
  'exercise',
  'showSolution',
  'hideSolution',
  'solution',
  'showHint',
  'hint',
  // checklist
  'checklist',
  'checklistProgress',
  'clearChecks',
  'savedHere',
  // timeline + callouts
  'timeline',
  'calloutDefinition',
  'calloutWarning',
  'calloutTip',
  'calloutNote',
  // chart
  'chartLabel',
] as const

export type PageLabels = Record<(typeof PAGE_LABEL_KEYS)[number], string>

export const EN_PAGE_LABELS: PageLabels = {
  overview: 'In a nutshell',
  play: 'Play',
  pause: 'Pause',
  previousStep: 'Previous step',
  nextStep: 'Next step',
  previousAct: 'Previous part',
  nextAct: 'Next part',
  resetAct: 'Restart this part',
  speed: 'Playback speed',
  stepOf: 'Step {current} of {total}',
  demoUnavailable: 'Interactive demo unavailable',
  parameters: 'Parameters',
  results: 'Results',
  simulation: 'Interactive simulation',
  animation: 'Interactive animation',
  simulatorUnavailable: 'Simulator unavailable',
  resetValues: 'Reset values',
  stepByStep: 'Step-by-step derivation',
  quiz: 'Quiz',
  questionOf: 'Question {current} of {total}',
  pickOne: 'Choose one answer',
  pickMany: 'Choose all the right answers',
  check: 'Check',
  correct: 'Correct',
  incorrect: 'Not quite',
  explanation: 'Explanation',
  nextQuestion: 'Next question',
  seeScore: 'See my score',
  score: 'Your score: {score} / {total}',
  retry: 'Try again',
  rightAnswers: 'Right answers highlighted',
  flashcards: 'Flashcards',
  cardOf: 'Card {current} of {total}',
  flipCard: 'Flip the card',
  previousCard: 'Previous card',
  nextCard: 'Next card',
  shuffle: 'Shuffle',
  tapToFlip: 'Tap to flip',
  exercise: 'Exercise',
  showSolution: 'Show the solution',
  hideSolution: 'Hide the solution',
  solution: 'Solution',
  showHint: 'Show a hint',
  hint: 'Hint',
  checklist: 'Checklist',
  checklistProgress: '{done} of {total} done',
  clearChecks: 'Clear all',
  savedHere: 'Your ticks are saved on this device.',
  timeline: 'Timeline',
  calloutDefinition: 'Definition',
  calloutWarning: 'Watch out',
  calloutTip: 'Tip',
  calloutNote: 'Note',
  chartLabel: 'Chart',
}

const cache = new Map<string, PageLabels>()

/** Labels in the language of the page (English for the languages we have no translation of). */
export async function getPageLabels(lang: string): Promise<PageLabels> {
  const ui = uiLanguageFor(lang)
  const hit = cache.get(ui)
  if (hit) return hit
  const tr = await loadTranslations(ui as SupportedLanguage)
  const own = (tr as unknown as Record<string, unknown>).interactivePage as
    Partial<PageLabels> | undefined
  const labels = { ...EN_PAGE_LABELS, ...(own ?? {}) }
  cache.set(ui, labels)
  return labels
}

export function fillLabel(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''))
}
