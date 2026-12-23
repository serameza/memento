export interface JournalEntry {
  id: string
  /** `YYYY-MM-DD` */
  day: string
  title: string | null
  /** Start of the text, without its formatting. */
  excerpt: string
  image: string | null
}

export interface Journal {
  /** Every day that has an entry, the latest first. */
  days: string[]
  /** The latest entries, in the same order. */
  entries: JournalEntry[]
}

/** Entries shown at first, and added by each "Show more". */
export const JOURNAL_PAGE = 30
