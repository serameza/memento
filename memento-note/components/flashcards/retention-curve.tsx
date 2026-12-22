'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'

interface WeekData {
  week: string
  rate: number
  total: number
}

interface RetentionCurveProps {
  data: WeekData[]
  className?: string
}

export function RetentionCurve({ data, className }: RetentionCurveProps) {
  const { t } = useLanguage()
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  // Draw at the real pixel width so strokes and labels keep their size (no viewBox scaling).
  const wrapRef = useRef<HTMLDivElement>(null)
  const [measuredWidth, setMeasuredWidth] = useState(500)
  useEffect(() => {
    const el = wrapRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0]?.contentRect.width ?? 0)
      if (w > 0) setMeasuredWidth(w)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [data.length])

  // Keep the weeks that have data
  const weeks = data.filter((w) => w.total > 0)

  if (weeks.length === 0) {
    return (
      <div
        className={cn(
          'flex h-28 items-center justify-center rounded-lg bg-surface-subtle px-6',
          className,
        )}
      >
        <p className="max-w-sm text-center text-[13px] text-muted-foreground">
          {t('flashcards.retentionNoDataYet')}
        </p>
      </div>
    )
  }

  // Dimensions SVG
  const width = measuredWidth
  const height = 160
  const padding = { top: 12, right: 24, left: 24, bottom: 28 }
  const chartWidth = width - padding.left - padding.right
  const chartHeight = height - padding.top - padding.bottom

  const points = weeks.map((w, i) => {
    // A single point is centred
    const x =
      weeks.length === 1
        ? padding.left + chartWidth / 2
        : padding.left + (i * chartWidth) / (weeks.length - 1)

    // Rate between 0 and 100
    const val = Math.max(0, Math.min(100, w.rate))
    const y = padding.top + chartHeight * (1 - val / 100)

    return { x, y, rate: w.rate, week: w.week, total: w.total }
  })

  let linePath = ''
  let areaPath = ''

  if (points.length === 1) {
    // A single week: horizontal dashed line and central point
    const yVal = points[0].y
    linePath = `M ${padding.left} ${yVal} L ${width - padding.right} ${yVal}`
  } else {
    linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
    areaPath = `${linePath} L ${points[points.length - 1].x} ${height - padding.bottom} L ${points[0].x} ${height - padding.bottom} Z`
  }

  const activePoint = hoveredIndex !== null ? points[hoveredIndex] : null

  return (
    <div ref={wrapRef} className={cn('relative w-full select-none', className)}>
      {/* Details of the hovered point */}
      <div className="mb-2 flex h-5 items-center text-xs" aria-live="polite">
        {activePoint ? (
          <p className="flex items-center gap-2 tabular-nums">
            <span className="font-medium text-foreground">
              {t('appViews.revision.curveRate', { rate: activePoint.rate })}
            </span>
            <span className="text-muted-foreground">
              {t('flashcards.heatmapDay', { count: activePoint.total })}
            </span>
            <span className="text-muted-foreground">
              · {t('appViews.revision.curveWeek', { date: activePoint.week.slice(5) })}
            </span>
          </p>
        ) : (
          <span className="text-muted-foreground">{t('appViews.revision.curveHint')}</span>
        )}
      </div>

      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block overflow-visible"
        style={{ direction: 'ltr' }}
      >
        {/* Grille */}
        <g style={{ stroke: 'var(--border)' }} strokeWidth={1}>
          <line x1={padding.left} y1={padding.top} x2={width - padding.right} y2={padding.top} />
          <line
            x1={padding.left}
            y1={padding.top + chartHeight / 2}
            x2={width - padding.right}
            y2={padding.top + chartHeight / 2}
          />
          <line
            x1={padding.left}
            y1={height - padding.bottom}
            x2={width - padding.right}
            y2={height - padding.bottom}
          />
        </g>

        {/* Area under the curve: light flat fill, no gradient */}
        {points.length > 1 && areaPath && (
          <path d={areaPath} style={{ fill: 'var(--primary)' }} fillOpacity={0.08} />
        )}

        {/* Courbe */}
        <path
          d={linePath}
          fill="none"
          style={{ stroke: 'var(--primary)' }}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={points.length === 1 ? '4 4' : undefined}
        />

        {/* Vertical guide on hover */}
        {activePoint && (
          <line
            x1={activePoint.x}
            y1={padding.top}
            x2={activePoint.x}
            y2={height - padding.bottom}
            style={{ stroke: 'var(--faint-foreground)' }}
            strokeWidth={1}
            strokeDasharray="2 2"
          />
        )}

        {/* Points and hover areas */}
        {points.map((p, idx) => {
          const isHovered = hoveredIndex === idx
          return (
            <g key={idx} className="cursor-pointer">
              <circle
                cx={p.x}
                cy={p.y}
                r={isHovered ? 4.5 : 3}
                style={{ fill: 'var(--primary)', stroke: 'var(--background)' }}
                strokeWidth={1.5}
              />
              <rect
                x={p.x - 20}
                y={padding.top}
                width={40}
                height={chartHeight}
                fill="transparent"
                onMouseEnter={() => setHoveredIndex(idx)}
                onMouseLeave={() => setHoveredIndex(null)}
              />
            </g>
          )
        })}

        {/* Semaines (axe X) */}
        {points.map((p, idx) => {
          const label = p.week.slice(5) // MM-DD
          const isHovered = hoveredIndex === idx
          const shouldShowLabel =
            points.length <= 8 || idx === 0 || idx === points.length - 1 || isHovered
          if (!shouldShowLabel) return null

          return (
            <text
              key={idx}
              x={p.x}
              y={height - 6}
              textAnchor="middle"
              className={cn(
                'select-none font-mono text-xs tabular-nums fill-muted-foreground',
                isHovered && 'fill-foreground',
              )}
            >
              {label}
            </text>
          )
        })}
      </svg>
    </div>
  )
}
