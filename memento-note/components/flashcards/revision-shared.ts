import { computeSm2Update } from '@/lib/flashcards/sm2'
import { getNotebookHue, INBOX_HUE, type NotebookHue } from '@/lib/theme/notebook-colors'
import type { Notebook } from '@/lib/types'

export interface DeckSummary {
  id: string
  name: string
  notebookId: string | null
  notebookName: string | null
  totalCards: number
  dueCount: number
  masteredCount: number
  lastReviewedAt: string | null
  nextReviewAt: string | null
}

export interface FlashcardItem {
  id: string
  front: string
  back: string
  type: string
  due: boolean
  mastered: boolean
  interval: number
  easinessFactor: number
  noteId: string | null
  noteTitle: string | null
}

export interface StatsResponse {
  heatmap: { date: string; count: number }[]
  retentionRate: number
  retentionByWeek: { week: string; rate: number; total: number }[]
  difficultCards: {
    id: string
    front: string
    easinessFactor: number
    deckId: string
    deckName: string
  }[]
  totalReviews: number
  streak: number
  totalCards: number
  masteredCount: number
}

export type SessionGrade = 1 | 2 | 3 | 4
export type ReviewMode = 'due' | 'all'

export const GRADES: SessionGrade[] = [1, 2, 3, 4]

/** i18n key (appViews.revision.*) and text colour of each grade button. */
export const GRADE_META: Record<SessionGrade, { key: string; text: string }> = {
  1: { key: 'gradeAgain', text: 'text-destructive' },
  2: { key: 'gradeHard', text: 'text-warning' },
  3: { key: 'gradeGood', text: '' },
  4: { key: 'gradeEasy', text: 'text-success' },
}

/** Days until the next review if the card is graded `grade` now: the real SM-2 update. */
export function nextIntervalDays(
  card: Pick<FlashcardItem, 'interval' | 'easinessFactor'>,
  grade: SessionGrade,
): number {
  return computeSm2Update(grade, {
    interval: card.interval ?? 1,
    easinessFactor: card.easinessFactor ?? 2.5,
  }).interval
}

/** "in 3 d" / "in 3 days": localised by Intl, months and years past 30 and 365 days. */
export function formatInDays(
  days: number,
  locale: string,
  style: 'short' | 'long' = 'short',
): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'always', style })
  if (days >= 365) return rtf.format(Math.round(days / 365), 'year')
  if (days >= 45) return rtf.format(Math.round(days / 30), 'month')
  return rtf.format(Math.max(1, days), 'day')
}

function findNotebook(list: Notebook[] | undefined, id: string): Notebook | null {
  if (!list) return null
  for (const nb of list) {
    if (nb.id === id) return nb
    const child = findNotebook(nb.children, id)
    if (child) return child
  }
  return null
}

/** Hue of the deck's notebook (stored colour, else derived from its id); neutral without notebook. */
export function deckHue(
  deck: Pick<DeckSummary, 'notebookId'> | null | undefined,
  notebooks: Notebook[],
): NotebookHue {
  if (!deck?.notebookId) return INBOX_HUE
  return getNotebookHue(findNotebook(notebooks, deck.notebookId) ?? { id: deck.notebookId })
}

function shuffleCards<T>(items: T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function buildSessionQueue(cards: FlashcardItem[], dueOnly: boolean): FlashcardItem[] {
  return shuffleCards(dueOnly ? cards.filter((c) => c.due) : cards)
}

/** "2 min 10 s", localised by Intl (short units). */
export function formatDuration(seconds: number, locale?: string): string {
  const unit = (value: number, u: 'minute' | 'second') =>
    new Intl.NumberFormat(locale, { style: 'unit', unit: u, unitDisplay: 'short' }).format(value)
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (m === 0) return unit(s, 'second')
  return s === 0 ? unit(m, 'minute') : `${unit(m, 'minute')} ${unit(s, 'second')}`
}
