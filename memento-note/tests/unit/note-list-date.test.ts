import { describe, expect, it } from 'vitest'
import { formatNoteListDate } from '@/lib/utils/format-localized-date'

const now = new Date(2026, 9, 29, 15, 0)

describe('formatNoteListDate', () => {
  it('says today and yesterday in the user language', () => {
    expect(formatNoteListDate(new Date(2026, 9, 29, 8, 0), 'fr', now)).toBe('Aujourd’hui')
    expect(formatNoteListDate(new Date(2026, 9, 28, 23, 0), 'fr', now)).toBe('Hier')
    expect(formatNoteListDate(new Date(2026, 9, 29, 1, 0), 'en', now)).toBe('Today')
  })

  it('drops the year for the current year only', () => {
    expect(formatNoteListDate(new Date(2026, 2, 3), 'en', now)).toBe('Mar 3')
    expect(formatNoteListDate(new Date(2025, 2, 3), 'en', now)).toBe('Mar 3, 2025')
  })

  it('returns an empty string for invalid dates', () => {
    expect(formatNoteListDate('not a date', 'fr', now)).toBe('')
  })
})
