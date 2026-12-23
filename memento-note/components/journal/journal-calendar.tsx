'use client'

import { MonthHeader, useMonthGrid } from '@/components/month-calendar'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { dateOfDayKey, formatFullDay } from '@/lib/utils/format-localized-date'

/** A small month: the days written carry a dot, and any day opens its entry. */
export function JournalCalendar({
  writtenDays,
  disabled,
  onOpenDay,
}: {
  writtenDays: ReadonlySet<string>
  disabled: boolean
  onOpenDay: (day: string) => void
}) {
  const { t, language } = useLanguage()
  const { month, showDay, weekdays, cells, today } = useMonthGrid('narrow')
  const dayFormat = new Intl.NumberFormat(language)

  return (
    <div>
      <MonthHeader month={month} onShowDay={showDay} className="mb-2 ps-2" />
      <div className="grid grid-cols-7 gap-y-0.5 text-center">
        {weekdays.map((weekday) => (
          <div
            key={weekday.name}
            title={weekday.name}
            className="py-1 text-xs text-muted-foreground"
          >
            {weekday.label}
          </div>
        ))}
        {cells.map((cell, i) => {
          if (!cell) return <div key={`blank-${i}`} />
          const written = writtenDays.has(cell.key)
          const date = formatFullDay(dateOfDayKey(cell.key), language)
          return (
            <button
              key={cell.key}
              type="button"
              disabled={disabled}
              onClick={() => onOpenDay(cell.key)}
              aria-label={t(written ? 'journal.openDay' : 'journal.writeDay', { date })}
              aria-current={cell.key === today ? 'date' : undefined}
              className={cn(
                'relative mx-auto flex size-9 items-center justify-center rounded-full text-[13px] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                cell.key === today
                  ? 'bg-primary font-medium text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                written && cell.key !== today && 'font-medium text-foreground',
              )}
            >
              {dayFormat.format(cell.day)}
              {written && (
                <span aria-hidden className="absolute bottom-1 size-1 rounded-full bg-current" />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
