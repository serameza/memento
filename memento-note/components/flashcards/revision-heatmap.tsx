'use client'

import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'

interface HeatmapDay {
  date: string
  count: number
}

interface RevisionHeatmapProps {
  data: HeatmapDay[]
  className?: string
  /** Flashcard reviews, or notes edited on the dashboard. */
  kind?: 'reviews' | 'edits'
  /** Overrides the title style (the Review page uses its panel title). */
  titleClassName?: string
}

function intensityClass(count: number, max: number): string {
  if (count <= 0) return 'bg-muted'
  const ratio = count / Math.max(max, 1)
  if (ratio >= 0.75) return 'bg-primary'
  if (ratio >= 0.5) return 'bg-primary/70'
  if (ratio >= 0.25) return 'bg-primary/45'
  return 'bg-primary/25'
}

function resolveDateLocale(langCode: string): string {
  if (langCode === 'fa') return 'fa-IR-u-ca-persian-nu-arabext'
  return langCode
}

export function RevisionHeatmap({
  data,
  className,
  kind = 'reviews',
  titleClassName,
}: RevisionHeatmapProps) {
  const { t, language } = useLanguage()
  const [hovered, setHovered] = useState<{ label: string; count: number; date: string } | null>(
    null,
  )
  const [selected, setSelected] = useState<{ label: string; count: number; date: string } | null>(
    null,
  )

  const dateLocale = resolveDateLocale(language ?? 'en')
  const prefix = kind === 'edits' ? 'homeDashboard.activityHeatmap' : 'flashcards.heatmap'

  const dayLabel = (count: number) => {
    if (count <= 0) return t(`${prefix}DayNone`)
    if (count === 1) return t(`${prefix}DayOne`)
    return t(`${prefix}Day`, { count })
  }

  const { cells, maxCount, totalReviews, monthLabels } = useMemo(() => {
    const map = new Map(data.map((d) => [d.date, d.count]))
    const now = new Date()
    const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))

    const cells: { date: string; count: number; label: string }[] = []
    const monthLabels: { index: number; label: string }[] = []
    let lastMonth = -1

    for (let i = 89; i >= 0; i--) {
      const d = new Date(todayUTC)
      d.setUTCDate(d.getUTCDate() - i)
      const key = d.toISOString().slice(0, 10)
      const count = map.get(key) || 0
      const month = d.getUTCMonth()

      if (month !== lastMonth) {
        monthLabels.push({
          index: 89 - i,
          label: d.toLocaleDateString(dateLocale, { month: 'short', timeZone: 'UTC' }),
        })
        lastMonth = month
      }

      cells.push({
        date: key,
        count,
        label: d.toLocaleDateString(dateLocale, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          timeZone: 'UTC',
        }),
      })
    }

    const maxCount = Math.max(1, ...cells.map((c) => c.count))
    const totalReviews = cells.reduce((s, c) => s + c.count, 0)
    return { cells, maxCount, totalReviews, monthLabels }
  }, [data, dateLocale])

  // Calendar layout: one column per 7 consecutive days, fixed 14 px cells + 3 px gaps.
  const CELL = 14
  const GAP = 3
  const colOffset = (index: number) => `${Math.floor(index / 7) * (CELL + GAP)}px`

  const activeInfo = hovered || selected

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <p className={cn('text-[13px] font-medium text-foreground', titleClassName)}>
          {t(`${prefix}Title`)}
        </p>
        <span className="text-xs text-muted-foreground tabular-nums">
          {totalReviews > 0
            ? t(`${prefix}Total`, { count: totalReviews })
            : t(
                kind === 'edits'
                  ? 'homeDashboard.activityHeatmapLast90'
                  : 'flashcards.heatmapLast90',
              )}
        </span>
      </div>

      <div className="overflow-x-auto pb-1 [scrollbar-width:thin]">
        <div className="w-fit">
          <div className="relative h-5">
            {monthLabels.map((m) => (
              <span
                key={m.label + m.index}
                className="absolute whitespace-nowrap text-xs leading-tight text-muted-foreground"
                style={{ insetInlineStart: colOffset(m.index) }}
              >
                {m.label}
              </span>
            ))}
          </div>

          <div className="grid grid-flow-col grid-rows-7 gap-[3px]">
            {cells.map((cell) => {
              const isHovered = hovered?.date === cell.date
              const isSelected = selected?.date === cell.date
              const reviewText = dayLabel(cell.count)

              return (
                <button
                  key={cell.date}
                  type="button"
                  title={`${reviewText} - ${cell.label}`}
                  className={cn(
                    'size-3.5 cursor-pointer rounded-[3px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
                    intensityClass(cell.count, maxCount),
                    (isHovered || isSelected) &&
                      'z-10 ring-2 ring-foreground/40 ring-offset-1 ring-offset-background',
                  )}
                  onMouseEnter={() =>
                    setHovered({ label: cell.label, count: cell.count, date: cell.date })
                  }
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => {
                    if (selected?.date === cell.date) {
                      setSelected(null)
                    } else {
                      setSelected({ label: cell.label, count: cell.count, date: cell.date })
                    }
                  }}
                />
              )
            })}
          </div>
        </div>
      </div>

      <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-1 text-xs">
        {activeInfo ? (
          <p className="flex items-center gap-1.5">
            <span className="font-medium text-foreground tabular-nums">
              {dayLabel(activeInfo.count)}
            </span>
            <span className="text-muted-foreground">· {activeInfo.label}</span>
          </p>
        ) : (
          <p className="text-muted-foreground">{t(`${prefix}Hint`)}</p>
        )}
        <div className="flex items-center gap-1.5" aria-hidden>
          <span className="text-muted-foreground">{t('flashcards.heatmapLess')}</span>
          <div className="flex gap-0.5">
            {['bg-muted', 'bg-primary/25', 'bg-primary/45', 'bg-primary/70', 'bg-primary'].map(
              (cls, i) => (
                <div key={i} className={cn('size-2.5 rounded-[2px]', cls)} />
              ),
            )}
          </div>
          <span className="text-muted-foreground">{t('flashcards.heatmapMore')}</span>
        </div>
      </div>
    </div>
  )
}
