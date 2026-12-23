'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import {
  addDays,
  calendarMonthOf,
  localDayKey,
  type CalendarMonth,
} from '@/lib/utils/format-localized-date'

export interface MonthCalendarItem {
  id: string
  label: string
  /** Done or past interest: struck through. */
  done?: boolean
  onOpen: () => void
}

const VISIBLE_PER_DAY = 3
const NAV_BUTTON =
  'inline-flex h-7 items-center justify-center rounded-md transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/**
 * One month in the calendar of the language: Jalali weeks from Saturday in Persian, Gregorian
 * weeks from Monday elsewhere.
 */
export function useMonthGrid(weekdayStyle: 'short' | 'narrow') {
  const { language } = useLanguage()
  const [shownDay, setShownDay] = useState(() => new Date())
  const month = useMemo(() => calendarMonthOf(shownDay, language), [shownDay, language])
  const firstWeekday = language === 'fa' ? 6 : 1

  const weekdayFormat = new Intl.DateTimeFormat(language, { weekday: weekdayStyle })
  const weekdayName = new Intl.DateTimeFormat(language, { weekday: 'long' })
  // 7 January 2024 was a Sunday, day 0 of the week.
  const weekdays = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(2024, 0, 7 + firstWeekday + i)
    return { label: weekdayFormat.format(day), name: weekdayName.format(day) }
  })
  const cells = useMemo(() => {
    const blanksBefore = (month.start.getDay() - firstWeekday + 7) % 7
    const days: Array<{ key: string; day: number } | null> = [
      ...Array<null>(blanksBefore).fill(null),
      ...Array.from({ length: month.length }, (_, i) => ({
        key: localDayKey(addDays(month.start, i)),
        day: i + 1,
      })),
    ]
    while (days.length % 7 !== 0) days.push(null)
    return days
  }, [month, firstWeekday])

  return { month, showDay: setShownDay, weekdays, cells, today: localDayKey(new Date()) }
}

/** Name of the month shown, and the way to the others. */
export function MonthHeader({
  month,
  onShowDay,
  className,
}: {
  month: CalendarMonth
  /** Shows the month of this day. */
  onShowDay: (day: Date) => void
  className?: string
}) {
  const { t } = useLanguage()

  return (
    <div className={cn('flex items-center justify-between', className)}>
      <h2 className="text-base font-medium first-letter:uppercase" aria-live="polite">
        {month.label}
      </h2>
      <div className="flex items-center gap-1 text-muted-foreground">
        <button
          type="button"
          onClick={() => onShowDay(new Date())}
          className={cn(NAV_BUTTON, 'px-2.5 text-[13px] font-medium')}
        >
          {t('time.today')}
        </button>
        <button
          type="button"
          onClick={() => onShowDay(addDays(month.start, -1))}
          aria-label={t('tasks.previousMonth')}
          title={t('tasks.previousMonth')}
          className={cn(NAV_BUTTON, 'w-7')}
        >
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => onShowDay(addDays(month.start, month.length))}
          aria-label={t('tasks.nextMonth')}
          title={t('tasks.nextMonth')}
          className={cn(NAV_BUTTON, 'w-7')}
        >
          <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
        </button>
      </div>
    </div>
  )
}

/** One month with the items of each day (`itemsByDay` is keyed by `YYYY-MM-DD`). */
export function MonthCalendar({ itemsByDay }: { itemsByDay: Map<string, MonthCalendarItem[]> }) {
  const { t, language } = useLanguage()
  const { month, showDay, weekdays, cells, today } = useMonthGrid('short')
  const [openDay, setOpenDay] = useState<string | null>(null)
  const dayFormat = new Intl.NumberFormat(language)

  return (
    <div className="w-full">
      <MonthHeader month={month} onShowDay={showDay} className="mb-4 px-1" />

      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-border bg-border">
        {weekdays.map((weekday) => (
          <div
            key={weekday.name}
            className="bg-surface-subtle px-1 py-1.5 text-center text-xs font-medium text-muted-foreground"
          >
            {weekday.label}
          </div>
        ))}
        {cells.map((cell, i) => {
          if (!cell) return <div key={`blank-${i}`} className="min-h-20 bg-surface-subtle" />
          const items = itemsByDay.get(cell.key) ?? []
          const shown = openDay === cell.key ? items : items.slice(0, VISIBLE_PER_DAY)
          const hidden = items.length - shown.length
          return (
            <div
              key={cell.key}
              className="flex min-h-20 min-w-0 flex-col gap-0.5 bg-background p-1"
            >
              <span
                aria-current={cell.key === today ? 'date' : undefined}
                className={cn(
                  'flex size-6 items-center justify-center rounded-full text-xs font-medium tabular-nums',
                  cell.key === today
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground',
                )}
              >
                {dayFormat.format(cell.day)}
              </span>
              {shown.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  dir="auto"
                  title={item.label}
                  onClick={item.onOpen}
                  className={cn(
                    'w-full truncate rounded bg-muted px-1.5 py-0.5 text-start text-xs leading-tight text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    item.done && 'text-muted-foreground line-through',
                  )}
                >
                  {item.label}
                </button>
              ))}
              {hidden > 0 && (
                <button
                  type="button"
                  onClick={() => setOpenDay(cell.key)}
                  aria-label={t('tasks.showMore', { count: dayFormat.format(hidden) })}
                  className="rounded px-1.5 text-start text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  +{dayFormat.format(hidden)}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
