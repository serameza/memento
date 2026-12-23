'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { localDayKey } from '@/lib/utils/format-localized-date'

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

/** One month, Monday first, with the items of each day (`itemsByDay` is keyed by `YYYY-MM-DD`). */
export function MonthCalendar({ itemsByDay }: { itemsByDay: Map<string, MonthCalendarItem[]> }) {
  const { t, language } = useLanguage()
  const [month, setMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [openDay, setOpenDay] = useState<string | null>(null)
  const shiftMonth = (by: number) =>
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + by, 1))

  // The grid follows the Gregorian calendar, also for languages whose default is another one.
  const weekdayFormat = new Intl.DateTimeFormat(language, { weekday: 'short' })
  const dayFormat = new Intl.NumberFormat(language)
  const monthFormat = new Intl.DateTimeFormat(language, {
    month: 'long',
    year: 'numeric',
    calendar: 'gregory',
  })
  // 1 January 2024 was a Monday, the first column of the grid.
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    weekdayFormat.format(new Date(2024, 0, 1 + i)),
  )

  const days = useMemo(() => {
    const year = month.getFullYear()
    const index = month.getMonth()
    const blanksBefore = (month.getDay() + 6) % 7
    const count = new Date(year, index + 1, 0).getDate()
    const cells: Array<{ key: string; day: number } | null> = [
      ...Array<null>(blanksBefore).fill(null),
      ...Array.from({ length: count }, (_, i) => ({
        key: localDayKey(new Date(year, index, i + 1)),
        day: i + 1,
      })),
    ]
    while (cells.length % 7 !== 0) cells.push(null)
    return cells
  }, [month])
  const today = localDayKey(new Date())

  return (
    <div className="w-full">
      <div className="mb-4 flex items-center justify-between px-1">
        <h2 className="text-base font-medium first-letter:uppercase" aria-live="polite">
          {monthFormat.format(month)}
        </h2>
        <div className="flex items-center gap-1 text-muted-foreground">
          <button
            type="button"
            onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}
            className={cn(NAV_BUTTON, 'px-2.5 text-[13px] font-medium')}
          >
            {t('time.today')}
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label={t('tasks.previousMonth')}
            title={t('tasks.previousMonth')}
            className={cn(NAV_BUTTON, 'w-7')}
          >
            <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label={t('tasks.nextMonth')}
            title={t('tasks.nextMonth')}
            className={cn(NAV_BUTTON, 'w-7')}
          >
            <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-border bg-border">
        {weekdays.map((weekday) => (
          <div
            key={weekday}
            className="bg-surface-subtle px-1 py-1.5 text-center text-xs font-medium text-muted-foreground"
          >
            {weekday}
          </div>
        ))}
        {days.map((cell, i) => {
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
