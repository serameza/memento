'use client'

import { useMemo } from 'react'
import 'katex/dist/katex.min.css'
import { intentColor } from '@/lib/interactive-demo/intent-colors'
import type { IntentId } from '@/lib/interactive-demo/types'
import { useDarkMode } from '@/components/interactive-demo/demo-speak'
import { usePageContext } from '@/components/interactive-page/page-context'
import { MathText } from '@/components/interactive-page/math-text'
import { renderTex } from '@/lib/interactive-page/math-text'
import { cn } from '@/lib/utils'

/** 20 → « 20 », 8.6956 → « 8,7 » (fr) / « 8.7 » (en): the number as the page's language writes it. */
export function formatSimNumber(v: number, lang: string, digits?: number): string {
  if (!Number.isFinite(v)) return '—'
  const abs = Math.abs(v)
  const max = digits ?? (abs >= 1000 ? 0 : abs >= 100 ? 1 : abs >= 1 ? 2 : abs === 0 ? 0 : 3)
  try {
    return new Intl.NumberFormat(lang, { maximumFractionDigits: max }).format(v)
  } catch {
    return String(Math.round(v * 10 ** max) / 10 ** max)
  }
}

function SimKaTeX({ tex, className }: { tex: string; className?: string }) {
  const html = useMemo(() => renderTex(tex), [tex])
  return (
    <span
      className={cn('inline-block max-w-full [&_.katex]:text-[1em]', className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

export function SimSlider({
  symbol,
  label,
  unit,
  min,
  max,
  step,
  value,
  intent,
  onChange,
}: {
  symbol: string
  label: string
  unit?: string
  min: number
  max: number
  step: number
  value: number
  intent?: IntentId
  onChange: (v: number) => void
}) {
  const dark = useDarkMode()
  const { lang } = usePageContext()
  const accent = intentColor(intent ?? 'highlight', dark)
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0
  const withUnit = (v: number) => `${formatSimNumber(v, lang)}${unit ? ` ${unit}` : ''}`
  return (
    <label
      className="ip-slider"
      style={{ ['--ip-accent' as string]: accent, ['--ip-pct' as string]: `${pct}%` }}
    >
      <span className="ip-slider-head">
        <span className="ip-slider-name">
          <SimKaTeX tex={symbol} />
          <MathText className="ip-slider-label" text={label} />
        </span>
        <output className="ip-slider-value">{withUnit(value)}</output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        aria-valuetext={withUnit(value)}
      />
      <span className="ip-slider-bounds">
        <span>{withUnit(min)}</span>
        <span>{withUnit(max)}</span>
      </span>
    </label>
  )
}

export function SimOutputCard({
  symbol,
  label,
  value,
  unit,
  intent,
  digits,
}: {
  symbol: string
  label: string
  value: number
  unit?: string
  intent?: IntentId
  digits?: number
}) {
  const dark = useDarkMode()
  const { lang } = usePageContext()
  const accent = intentColor(intent ?? 'highlight', dark)
  const finite = Number.isFinite(value)
  return (
    <div className="ip-out" style={{ ['--ip-accent' as string]: accent }}>
      <MathText as="div" className="ip-out-label" text={label} />
      <div className="ip-out-row">
        <SimKaTeX tex={symbol} className="ip-out-symbol" />
        <span className={cn('ip-out-value', !finite && 'is-empty')} data-testid="sim-output">
          {formatSimNumber(value, lang, digits)}
          {finite && unit ? ` ${unit}` : ''}
        </span>
      </div>
    </div>
  )
}

/** Small section heading inside a simulator card. */
export function SimHeading({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return <p className={cn('ip-sim-heading', className)}>{children}</p>
}
