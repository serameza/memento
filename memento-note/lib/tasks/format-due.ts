import { dateOfDayKey, formatNoteListDate, localDayKey } from '@/lib/utils/format-localized-date'

/** "Today", "Tomorrow", "Jan 12" (year when it differs), in the user's language. */
export function formatDueDay(day: string, language: string, tomorrowLabel: string): string {
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  if (day === localDayKey(tomorrow)) return tomorrowLabel
  return formatNoteListDate(dateOfDayKey(day), language)
}

/** The day `count` days from now, as stored on a task. */
export function dayFromNow(count: number): string {
  const date = new Date()
  date.setDate(date.getDate() + count)
  return localDayKey(date)
}
