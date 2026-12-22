import { format, type Locale } from 'date-fns'
import { toJalaali } from 'jalaali-js'

const JALALI_MONTHS_FA = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const

/** Western digits → Persian (Extended Arabic-Indic) numerals, e.g. 1405 → ۱۴۰۵ */
function toPersianDigits(input: string): string {
  return input.replace(/\d/g, (ch) => PERSIAN_DIGITS[Number(ch)] ?? ch)
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`
}

function formatJalaliAbsolute(date: Date, pattern: string): string {
  const { jy, jm, jd } = toJalaali(date)
  const monthName = JALALI_MONTHS_FA[jm - 1]
  const h = pad2(date.getHours())
  const min = pad2(date.getMinutes())

  let s: string
  switch (pattern) {
    case 'd MMM yyyy':
      s = `${jd} ${monthName} ${jy}`
      break
    case 'd MMM yyyy · HH:mm':
      s = `${jd} ${monthName} ${jy} · ${h}:${min}`
      break
    case 'd MMM yyyy HH:mm':
      s = `${jd} ${monthName} ${jy} ${h}:${min}`
      break
    case 'd MMM · HH:mm':
      s = `${jd} ${monthName} · ${h}:${min}`
      break
    case 'd MMM':
      s = `${jd} ${monthName}`
      break
    case 'MMM d, yyyy':
      s = `${monthName} ${jd}، ${jy}`
      break
    default:
      s = `${jd} ${monthName} ${jy}`
  }
  return toPersianDigits(s)
}

/**
 * Absolute calendar dates for Persian (`fa`) use the Solar Hijri (Jalali / هجری شمسی) calendar.
 * Times remain in the user's local timezone. For relative phrases, keep using `formatDistanceToNow` with `faIR`.
 */
export function formatAbsoluteDateLocalized(
  date: Date | string,
  language: string,
  pattern: string,
  locale: Locale,
): string {
  const d = typeof date === 'string' ? new Date(date) : date
  if (language === 'fa') {
    return formatJalaliAbsolute(d, pattern)
  }
  return format(d, pattern, { locale })
}

const INTL_LOCALE: Record<string, string> = {
  zh: 'zh-CN',
  fa: 'fa-IR',
}

/**
 * Calendar day for note lists and the editor, in the user's locale.
 * Uses the local timezone (same as `formatAbsoluteDateLocalized`) so a late-evening
 * note does not jump to the previous UTC day. Persian uses Jalali + Persian digits.
 */
export function formatNoteCalendarDate(date: Date | string, language: string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  if (Number.isNaN(d.getTime())) return ''
  if (language === 'fa') {
    return formatJalaliAbsolute(d, 'd MMM yyyy')
  }
  const locale = INTL_LOCALE[language] || language
  try {
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(d)
  } catch {
    return new Intl.DateTimeFormat('en', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(d)
  }
}

export function dateTextDirection(language: string): 'rtl' | 'ltr' {
  return language === 'fa' || language === 'ar' ? 'rtl' : 'ltr'
}

/**
 * Short "last modified" label for note lists (list, grid, table share it):
 * "Today" / "Yesterday" in the user's language, then "29 Oct.",
 * with the year only when it differs from the current one. Persian uses Jalali.
 */
export function formatNoteListDate(
  date: Date | string,
  language: string,
  now: Date = new Date(),
): string {
  const d = typeof date === 'string' ? new Date(date) : date
  if (Number.isNaN(d.getTime())) return ''
  const locale = INTL_LOCALE[language] || language
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dayDiff = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000)
  if (dayDiff === 0 || dayDiff === 1) {
    try {
      const label = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-dayDiff, 'day')
      return label.charAt(0).toLocaleUpperCase(locale) + label.slice(1)
    } catch {
      // fall through to the calendar date
    }
  }
  const sameYear = d.getFullYear() === now.getFullYear()
  if (language === 'fa') {
    const sameJalaliYear = toJalaali(d).jy === toJalaali(now).jy
    return formatJalaliAbsolute(d, sameJalaliYear ? 'd MMM' : 'd MMM yyyy')
  }
  const options: Intl.DateTimeFormatOptions = sameYear
    ? { day: 'numeric', month: 'short' }
    : { day: 'numeric', month: 'short', year: 'numeric' }
  try {
    return new Intl.DateTimeFormat(locale, options).format(d)
  } catch {
    return new Intl.DateTimeFormat('en', options).format(d)
  }
}

/** Hour and minute of a note, in the user's locale ("14:32", Persian digits in fa). */
export function formatNoteTime(date: Date | string, language: string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  if (Number.isNaN(d.getTime())) return ''
  const locale = INTL_LOCALE[language] || language
  try {
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(d)
  } catch {
    return new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit' }).format(d)
  }
}

/** Local calendar-day key (YYYY-MM-DD), to group notes by day. */
export function localDayKey(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Heading of a day group in note lists: "Today", "Yesterday", then "Monday 3 November"
 * within the last week, then "12 October" (year added when it differs). Persian: Jalali.
 */
export function formatDayHeading(
  date: Date | string,
  language: string,
  now: Date = new Date(),
): string {
  const d = typeof date === 'string' ? new Date(date) : date
  if (Number.isNaN(d.getTime())) return ''
  const locale = INTL_LOCALE[language] || language
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dayDiff = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000)
  const cap = (s: string) => s.charAt(0).toLocaleUpperCase(locale) + s.slice(1)
  if (dayDiff === 0 || dayDiff === 1) {
    try {
      return cap(new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-dayDiff, 'day'))
    } catch {
      /* fall through */
    }
  }
  if (language === 'fa') {
    const sameJalaliYear = toJalaali(d).jy === toJalaali(now).jy
    const dayMonth = formatJalaliAbsolute(d, sameJalaliYear ? 'd MMM' : 'd MMM yyyy')
    if (dayDiff > 1 && dayDiff < 7) {
      try {
        return `${new Intl.DateTimeFormat('fa-IR', { weekday: 'long' }).format(d)} ${dayMonth}`
      } catch {
        /* fall through */
      }
    }
    return dayMonth
  }
  const sameYear = d.getFullYear() === now.getFullYear()
  const options: Intl.DateTimeFormatOptions =
    dayDiff > 1 && dayDiff < 7
      ? { weekday: 'long', day: 'numeric', month: 'long' }
      : sameYear
        ? { day: 'numeric', month: 'long' }
        : { day: 'numeric', month: 'long', year: 'numeric' }
  try {
    return cap(new Intl.DateTimeFormat(locale, options).format(d))
  } catch {
    return cap(new Intl.DateTimeFormat('en', options).format(d))
  }
}
