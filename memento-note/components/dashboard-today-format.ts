import { useEffect, useState } from 'react'

/** True below the `sm` breakpoint (phones). */
export function useIsNarrow(): boolean {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)')
    const sync = () => setNarrow(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return narrow
}

/**
 * Small formatting helpers of the "Today" view. No network, no AI: everything here
 * works on data the dashboard already has.
 */

type T = (key: string, params?: Record<string, string | number>) => string

const LOCALES: Record<string, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
  de: 'de-DE',
  it: 'it-IT',
  pt: 'pt-PT',
  nl: 'nl-NL',
  pl: 'pl-PL',
  ru: 'ru-RU',
  zh: 'zh-CN',
  ja: 'ja-JP',
  ko: 'ko-KR',
  ar: 'ar-SA',
  fa: 'fa-IR',
  hi: 'hi-IN',
}

export function localeForLanguage(language: string): string {
  return LOCALES[language] || language
}

/** ISO 8601 week number. */
export function isoWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const day = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

export type DayPart = 'morning' | 'afternoon' | 'evening'

export function dayPart(date = new Date()): DayPart {
  const h = date.getHours()
  if (h < 12 && h >= 4) return 'morning'
  if (h >= 12 && h < 18) return 'afternoon'
  return 'evening'
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/** "07:05" on a 24-hour clock (two digits, so times line up in a column) or "7:05 AM". */
export function formatClock(date: Date, locale: string): string {
  const { hour12 } = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions()
  return date.toLocaleTimeString(locale, {
    hour: hour12 ? 'numeric' : '2-digit',
    minute: '2-digit',
  })
}

/** "in 3 h", "in 25 min". */
export function formatIn(date: Date, locale: string, now = new Date()): string {
  const mins = Math.max(1, Math.round((date.getTime() - now.getTime()) / 60000))
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
  return mins < 60 ? rtf.format(mins, 'minute') : rtf.format(Math.round(mins / 60), 'hour')
}

/**
 * Compact moment for a list column: the time today, "yesterday" / "tomorrow", a short weekday
 * within the week, otherwise day and month.
 */
export function formatShortWhen(iso: string, locale: string, now = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  if (isSameDay(date, now)) return formatClock(date, locale)
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const dayDiff = Math.round((startOf(date) - startOf(now)) / 86400000)
  if (dayDiff === -1 || dayDiff === 1) {
    return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(dayDiff, 'day')
  }
  if (Math.abs(dayDiff) < 7) return date.toLocaleDateString(locale, { weekday: 'short' })
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
}

/** Long form for a sentence: "Thursday", "12 November". */
export function formatLongWhen(iso: string, locale: string, now = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const dayDiff = Math.round((startOf(date) - startOf(now)) / 86400000)
  if (dayDiff === 0 || dayDiff === 1) {
    return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(dayDiff, 'day')
  }
  if (dayDiff > 1 && dayDiff < 7) return date.toLocaleDateString(locale, { weekday: 'long' })
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'long' })
}

export function formatRelativeTime(dateStr: string, t: T): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)
  if (mins < 1) return t('time.justNow')
  if (mins < 60) return t('time.minutesAgo', { count: mins })
  if (hours < 24) return t('time.hoursAgo', { count: hours })
  return t('time.daysAgo', { count: days })
}

function stripHtml(html: string | null | undefined): string {
  if (!html) return ''
  return html
    .replace(/<\/(p|li|h\d|tr|div)>/gi, '. ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, '’')
    .replace(/&quot;/g, '"')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/(\.\s*){2,}/g, '. ')
    .replace(/^[\s.]+/, '')
    .trim()
}

/** Plain excerpt of a note body, cut on a word boundary. */
export function plainExcerpt(content: string | null | undefined, max = 180): string {
  const plain = stripHtml(content)
  if (plain.length <= max) return plain
  const cut = plain.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trim()}…`
}

/** Lower-case, accent-free form used for word matching. */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/**
 * A short line worth quoting from a note, chosen without AI: a sentence that mentions one of
 * `words`, else one carrying a figure, else the first sentence. The clause after a colon wins
 * when it is meaningful on its own ("Budget: no more than 12k before March" → the second part).
 */
export function pickQuote(
  content: string | null | undefined,
  words: string[] = [],
  max = 72,
): string | null {
  const plain = stripHtml(content)
  if (!plain) return null
  const sentences = plain
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.replace(/[.\s]+$/, '').trim())
    .filter((s) => s.length >= 8)
  if (sentences.length === 0) return null
  const folded = words.map(foldText)
  const byWord = folded.length
    ? sentences.find((s) => folded.some((w) => foldText(s).includes(w)))
    : undefined
  const byFigure = sentences.find((s) => /\d/.test(s))
  let line = byWord ?? byFigure ?? sentences[0]
  const colon = line.indexOf(':')
  if (colon > 0 && line.length - colon > 14) line = line.slice(colon + 1).trim()
  if (line.length > max) {
    const cut = line.slice(0, max)
    const space = cut.lastIndexOf(' ')
    line = `${(space > max * 0.6 ? cut.slice(0, space) : cut).trim()}…`
  }
  return line
}

/** `Note.images` arrives as a JSON string from raw Prisma rows, or as an array once parsed. */
export function parseImages(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((x): x is string => typeof x === 'string')
  if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      const v = JSON.parse(raw)
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
    } catch {
      return []
    }
  }
  return []
}

/** First name from the session's display name ("Camille Martin" → "Camille"). */
export function firstNameOf(name: string | null | undefined): string | null {
  const n = name?.trim()
  return n ? n.split(/\s+/)[0] : null
}

/** Capitalise the first letter for a sentence start (weekday names are lower-case in French). */
export function capitalize(text: string, locale: string): string {
  return text ? text.charAt(0).toLocaleUpperCase(locale) + text.slice(1) : text
}
