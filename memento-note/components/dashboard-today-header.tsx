'use client'

import { Fragment, type ReactNode } from 'react'
import Link from 'next/link'
import { Moon, Sun, Sunrise } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import {
  capitalize,
  dayPart,
  formatClock,
  formatLongWhen,
  isoWeek,
  isSameDay,
  localeForLanguage,
  type DayPart,
} from '@/components/dashboard-today-format'

const PART_ICON: Record<DayPart, typeof Sun> = { morning: Sunrise, afternoon: Sun, evening: Moon }

/** "Wednesday 4 November · week 45" (the week is dropped on small screens). */
export function DashboardDateLine() {
  const { t, language } = useLanguage()
  const locale = localeForLanguage(language)
  const now = new Date()
  const date = capitalize(
    now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }),
    locale,
  )
  return (
    <p className="font-mono text-xs text-muted-foreground">
      {date}
      <span className="max-sm:hidden">
        {' '}
        · {t('todayView.weekNumber', { week: isoWeek(now).toLocaleString(locale) })}
      </span>
    </p>
  )
}

/** "Good morning Camille." / "Good evening.": first name from the session, none if unknown. */
export function DashboardGreeting({ firstName }: { firstName: string | null }) {
  const { t } = useLanguage()
  const part = dayPart()
  const key =
    part === 'morning'
      ? 'greetingMorning'
      : part === 'afternoon'
        ? 'greetingAfternoon'
        : 'greetingEvening'
  return (
    <h1 className="font-serif text-[42px] font-normal leading-[1.04] tracking-[-0.022em] text-foreground sm:text-[56px] sm:leading-[1.02] sm:tracking-[-0.025em] md:text-[60px]">
      {firstName ? t(`todayView.${key}`, { name: firstName }) : t(`todayView.${key}Anon`)}
    </h1>
  )
}

export interface MorningSummaryInput {
  meeting: {
    title: string
    start: string
    notesCount: number | null
    firstNote: string | null
  } | null
  reminder: { title: string; reminder: string | null } | null
  inboxCount: number
  dueFlashcards: number
  bridge: { title: string; a: string; b: string } | null
  insight: { a: string; b: string } | null
}

const SLOT = '\u0001'

const summaryLinkClass =
  'rounded-sm text-foreground underline decoration-primary/50 decoration-1 underline-offset-[5px] transition-colors duration-150 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none'

/**
 * The morning summary, COMPOSED WITHOUT AI from what the dashboard already loaded:
 * next meeting (if a calendar is connected), next reminder, inbox, cards due, last bridge
 * note or connection. The chip says "Your morning": nothing claims an AI wrote it.
 */
export function DashboardMorningSummary({
  input,
  loading,
  onOpenMeeting,
  reminderHref,
}: {
  input: MorningSummaryInput
  loading?: boolean
  onOpenMeeting?: () => void
  /** Address of the note behind the next reminder: its title becomes a link. */
  reminderHref?: string | null
}) {
  const { t, language } = useLanguage()
  const locale = localeForLanguage(language)
  const part = dayPart()
  const Icon = PART_ICON[part]
  const plural = (base: string, count: number, params: Record<string, string | number> = {}) =>
    t(`todayView.${base}${count === 1 ? 'One' : 'Other'}`, {
      count: count.toLocaleString(locale),
      ...params,
    })

  const sentences: ReactNode[] = []
  const { meeting, reminder, inboxCount, dueFlashcards, bridge, insight } = input

  if (meeting) {
    const [before, after = ''] = t('todayView.summaryMeeting', {
      time: formatClock(new Date(meeting.start), locale),
      title: SLOT,
    }).split(SLOT)
    sentences.push(
      <Fragment key="meeting">
        {before}
        {onOpenMeeting ? (
          <button type="button" onClick={onOpenMeeting} className={summaryLinkClass}>
            {meeting.title}
          </button>
        ) : (
          <span className="text-foreground">{meeting.title}</span>
        )}
        {after}
      </Fragment>,
    )
    if (meeting.notesCount && meeting.firstNote) {
      sentences.push(plural('summaryMeetingNotes', meeting.notesCount, { note: meeting.firstNote }))
    }
  }

  if (reminder?.reminder) {
    const when = new Date(reminder.reminder)
    const today = isSameDay(when, new Date())
    if (!meeting || today) {
      const [before, after = ''] = (
        today
          ? t('todayView.summaryReminderToday', { time: formatClock(when, locale), title: SLOT })
          : t('todayView.summaryReminderLater', {
              when: formatLongWhen(reminder.reminder, locale),
              title: SLOT,
            })
      ).split(SLOT)
      sentences.push(
        <Fragment key="reminder">
          {before}
          {reminderHref ? (
            <Link href={reminderHref} className={summaryLinkClass}>
              {reminder.title}
            </Link>
          ) : (
            <span className="text-foreground">{reminder.title}</span>
          )}
          {after}
        </Fragment>,
      )
    }
  }

  if (bridge) sentences.push(t('todayView.summaryBridge', bridge))
  else if (insight) sentences.push(t('todayView.summaryInsight', insight))

  if (inboxCount > 0) sentences.push(plural('summaryInbox', inboxCount))
  if (dueFlashcards > 0) sentences.push(plural('summaryCards', dueFlashcards))

  if (sentences.length === 0) sentences.push(t('todayView.summaryCalm'))

  return (
    <div className="flex max-w-[760px] flex-col gap-2.5">
      <span className="inline-flex h-6 items-center gap-1.5 self-start rounded-full bg-ai-soft px-2.5 text-xs font-medium text-ai max-sm:hidden">
        <Icon size={13} strokeWidth={2} aria-hidden />
        {t(
          `todayView.summaryChip${part === 'morning' ? 'Morning' : part === 'afternoon' ? 'Afternoon' : 'Evening'}`,
        )}
      </span>
      {loading ? (
        <div className="space-y-3 py-1.5" aria-hidden>
          <div className="h-4 w-[92%] animate-pulse rounded bg-muted motion-reduce:animate-none" />
          <div className="h-4 w-[70%] animate-pulse rounded bg-muted motion-reduce:animate-none" />
        </div>
      ) : (
        <p className="font-serif text-[19px] font-normal leading-[1.45] text-body-ink sm:text-[20px] md:text-[23px]">
          {sentences.map((s, i) => (
            // Phones keep the first two sentences.
            <span key={i} className={cn(i >= 2 && 'max-sm:hidden')}>
              {i > 0 && language !== 'zh' && language !== 'ja' ? ' ' : null}
              {s}
            </span>
          ))}
        </p>
      )}
    </div>
  )
}
