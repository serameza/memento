import { useEffect, useState } from 'react'
import { getNotebookHue, type NotebookHue } from '@/lib/theme/notebook-colors'
import { formatClock, localeForLanguage } from '@/components/dashboard-today-format'

/**
 * Formatting helpers of the Agents view. No network, no AI: every sentence is composed from
 * data the page already has (schedule, runs, proposals).
 */

type T = (key: string, params?: Record<string, string | number>) => string

export { localeForLanguage }

/** An agent's hue: its target notebook's when it writes to one, otherwise derived from its id. */
export function agentHue(agent: {
  id: string
  notebook?: { id: string; color?: string | null } | null
}): NotebookHue {
  return agent.notebook ? getNotebookHue(agent.notebook) : getNotebookHue({ id: agent.id })
}

export function hueOf(
  agentId: string,
  notebookId: string | null,
  notebookColor: string | null,
): NotebookHue {
  return notebookId
    ? getNotebookHue({ id: notebookId, color: notebookColor })
    : getNotebookHue({ id: agentId })
}

function kebabToCamel(value: string) {
  return value.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
}

/** Agent names and descriptions may hold an i18n key (installed from a template). */
export function resolveStoredLabel(t: T, value: string) {
  if (!value.startsWith('agents.')) return value
  const translated = t(value)
  return translated !== value ? translated : value
}

export function typeLabel(t: T, type: string | null | undefined): string {
  const key = `agents.types.${kebabToCamel(type || 'custom')}`
  const label = t(key)
  return label !== key ? label : t('agents.types.custom')
}

function clockOf(time: string | null | undefined, locale: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time || '08:00')
  const d = new Date()
  d.setHours(m ? Number(m[1]) : 8, m ? Number(m[2]) : 0, 0, 0)
  return formatClock(d, locale)
}

/** "Every day, 07:00", "Every week, Thursday 09:00", "On demand". */
export function rhythmLabel(
  t: T,
  language: string,
  agent: { frequency: string; scheduledTime?: string | null; scheduledDay?: number | null },
): string {
  const locale = localeForLanguage(language)
  const time = clockOf(agent.scheduledTime, locale)
  switch (agent.frequency) {
    case 'hourly':
      return t('appViews.agents.rhythmHourly')
    case 'daily':
      return t('appViews.agents.rhythmDaily', { time })
    case 'weekly': {
      // scheduledDay: 0 = Monday … 6 = Sunday. 2024-01-01 was a Monday.
      const ref = new Date(2024, 0, 1 + ((agent.scheduledDay ?? 0) % 7))
      const day = ref.toLocaleDateString(locale, { weekday: 'long' })
      return t('appViews.agents.rhythmWeekly', { day, time })
    }
    case 'monthly':
      return t('appViews.agents.rhythmMonthly', {
        day: (agent.scheduledDay ?? 1).toLocaleString(locale),
        time,
      })
    default:
      return t('appViews.agents.rhythmManual')
  }
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

function capitalize(text: string, locale: string) {
  return text ? text.charAt(0).toLocaleUpperCase(locale) + text.slice(1) : text
}

/** « Aujourd’hui · 07:05 », « Hier · 03:01 », « Lundi · 07:04 », « 28 oct. · 07:04 ». */
export function formatMoment(value: string | Date, language: string, now = new Date()): string {
  const locale = localeForLanguage(language)
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const diff = Math.round((startOfDay(date) - startOfDay(now)) / 86400000)
  let day: string
  if (diff === 0 || diff === -1)
    day = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(diff, 'day')
  else if (diff > -7 && diff < 0) day = date.toLocaleDateString(locale, { weekday: 'long' })
  else day = date.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  return `${capitalize(day, locale)} · ${formatClock(date, locale)}`
}

/** "3 hours ago", "in 2 days". */
export function formatRelative(value: string | Date, language: string, now = new Date()): string {
  const locale = localeForLanguage(language)
  const date = new Date(value)
  const secs = Math.round((date.getTime() - now.getTime()) / 1000)
  const abs = Math.abs(secs)
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  if (abs < 60) return rtf.format(0, 'second')
  if (abs < 3600) return rtf.format(Math.round(secs / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(secs / 3600), 'hour')
  if (abs < 86400 * 30) return rtf.format(Math.round(secs / 86400), 'day')
  return rtf.format(Math.round(secs / (86400 * 30)), 'month')
}

/** Picks the One / Other variant of a key, with a localized count. */
export function plural(
  t: T,
  language: string,
  base: string,
  count: number,
  params: Record<string, string | number> = {},
) {
  return t(`${base}${count === 1 ? 'One' : 'Other'}`, {
    count: count.toLocaleString(localeForLanguage(language)),
    ...params,
  })
}

/** False during SSR and hydration: times are rendered in the browser's time zone only. */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])
  return mounted
}
