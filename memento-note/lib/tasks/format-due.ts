import { formatNoteListDate, localDayKey } from '@/lib/utils/format-localized-date'

/** Local midnight of a deadline: `new Date('2026-12-31')` would be the day before, west of Greenwich. */
function dueDate(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date)
}

/** "Today", "Tomorrow", "Jan 12" (year when it differs), in the user's language. */
export function formatDueDay(day: string, language: string, tomorrowLabel: string): string {
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  if (day === localDayKey(tomorrow)) return tomorrowLabel
  return formatNoteListDate(dueDate(day), language)
}

/** The day `count` days from now, as stored on a task. */
export function dayFromNow(count: number): string {
  const date = new Date()
  date.setDate(date.getDate() + count)
  return localDayKey(date)
}
