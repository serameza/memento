'use client'

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { InteractiveDemoPlayer } from '@/components/interactive-demo/interactive-demo-player'
import { useDarkMode } from '@/components/interactive-demo/demo-speak'
import {
  ChecklistBlockView,
  ExerciseBlockView,
  FlashcardsBlockView,
  QuizBlockView,
  TimelineBlockView,
} from '@/components/interactive-page/learning-blocks'
import { MathText } from '@/components/interactive-page/math-text'
import { usePageContext } from '@/components/interactive-page/page-context'
import { PageFormula, PageMd } from '@/components/interactive-page/page-md'
import { SimBlockView } from '@/components/interactive-page/sim-block'
import { StepsBlockView } from '@/components/interactive-page/steps-block'
import { intentColor } from '@/lib/interactive-demo/intent-colors'
import type { IntentId } from '@/lib/interactive-demo/types'
import type { PageBlock } from '@/lib/interactive-page'
import { plainText } from '@/lib/interactive-page/math-text'

function IntentBadge({ label, intent }: { label: string; intent?: IntentId }) {
  const dark = useDarkMode()
  const color = intentColor(intent ?? 'highlight', dark)
  return (
    <span
      className="ip-badge"
      style={{ color, backgroundColor: `${color}1f`, borderColor: `${color}55` }}
    >
      <MathText text={label} />
    </span>
  )
}

function formatValue(v: unknown, lang: string, unit?: string): string {
  if (typeof v !== 'number') return String(v)
  let n: string
  try {
    n = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(v)
  } catch {
    n = String(v)
  }
  if (!unit) return n
  return unit === '%' ? `${n} %` : `${n} ${unit}`
}

function ChartBlockView({ block }: { block: Extract<PageBlock, { type: 'chart' }> }) {
  const dark = useDarkMode()
  const { lang, labels } = usePageContext()
  const { series, categories, unit, chartType } = block.payload
  const maxLen = Math.max(...series.map((s) => s.values.length), 0)
  const data = Array.from({ length: maxLen }, (_, i) => {
    const row: Record<string, number | string | undefined> = {
      name: categories?.[i] ?? String(i + 1),
    }
    for (const s of series) row[s.id] = s.values[i]
    return row
  })
  const Chart = chartType === 'bar' ? BarChart : chartType === 'area' ? AreaChart : LineChart
  const tick = { fontSize: 12, fill: dark ? '#a39c90' : '#6a655d' }
  const fmt = (v: unknown) => formatValue(v, lang, unit)
  const label = (s: (typeof series)[number]) => s.label ?? s.id
  const ariaLabel = [labels.chartLabel, ...series.map(label), ...(categories ?? [])].join(' · ')

  return (
    <figure className="ip-figure ip-chart">
      <div className="ip-chart-box is-tall" role="img" aria-label={plainText(ariaLabel)}>
        <ResponsiveContainer width="100%" height="100%">
          <Chart data={data} margin={{ top: 22, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke={dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}
            />
            <XAxis dataKey="name" tick={tick} axisLine={false} tickLine={false} />
            <YAxis
              tick={tick}
              width={unit ? 52 : 40}
              axisLine={false}
              tickLine={false}
              tickFormatter={fmt}
              domain={chartType === 'bar' ? [0, 'auto'] : ['auto', 'auto']}
            />
            <Tooltip formatter={(v) => fmt(v)} />
            {series.length > 1 ? (
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            ) : null}
            {series.map((s) => {
              const color = intentColor(s.intent ?? 'highlight', dark)
              if (chartType === 'bar') {
                return (
                  <Bar
                    key={s.id}
                    dataKey={s.id}
                    name={label(s)}
                    fill={color}
                    radius={[5, 5, 0, 0]}
                    isAnimationActive={false}
                    maxBarSize={72}
                  >
                    <LabelList
                      dataKey={s.id}
                      position="top"
                      formatter={fmt}
                      style={{ fontSize: 12, fontWeight: 600, fill: dark ? '#ece8e0' : '#1f1d1a' }}
                    />
                  </Bar>
                )
              }
              if (chartType === 'area') {
                return (
                  <Area
                    key={s.id}
                    type="monotone"
                    dataKey={s.id}
                    name={label(s)}
                    stroke={color}
                    fill={color}
                    fillOpacity={0.2}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                )
              }
              return (
                <Line
                  key={s.id}
                  type="monotone"
                  dataKey={s.id}
                  name={label(s)}
                  stroke={color}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  isAnimationActive={false}
                />
              )
            })}
          </Chart>
        </ResponsiveContainer>
      </div>
      {block.caption ? (
        <MathText as="figcaption" className="ip-caption" text={block.caption} />
      ) : null}
    </figure>
  )
}

export function PageBlockView({
  block,
  demoMode = 'static',
}: {
  block: PageBlock
  demoMode?: 'interactive' | 'static'
  lang?: string
}) {
  const { labels } = usePageContext()

  if (block.type === 'prose') {
    return <PageMd md={block.md} className="ip-prose" />
  }

  if (block.type === 'formula') {
    return <PageFormula tex={block.tex} caption={block.caption} />
  }

  if (block.type === 'callout') {
    const kindLabel =
      block.kind === 'definition'
        ? labels.calloutDefinition
        : block.kind === 'warning'
          ? labels.calloutWarning
          : block.kind === 'tip'
            ? labels.calloutTip
            : labels.calloutNote
    return (
      <aside className="ip-callout" data-kind={block.kind}>
        <p className="ip-callout-label">
          {kindLabel}
          {block.title ? (
            <>
              {' '}
              · <MathText text={block.title} />
            </>
          ) : null}
        </p>
        <PageMd md={block.md} />
      </aside>
    )
  }

  if (block.type === 'demo') {
    return (
      <figure className="ip-figure ip-demo">
        {block.caption ? (
          <MathText as="p" className="ip-demo-caption" text={block.caption} />
        ) : null}
        <InteractiveDemoPlayer demo={block.demo} mode={demoMode} labels={labels} />
        {demoMode === 'static' ? (
          <noscript>
            <ol className="ip-noscript-list">
              {block.demo.acts.flatMap((a) =>
                a.steps.map((s) => (
                  <li key={s.id}>
                    {a.title ? <strong>{a.title} — </strong> : null}
                    {plainText(s.speak)}
                  </li>
                )),
              )}
            </ol>
          </noscript>
        ) : null}
      </figure>
    )
  }

  if (block.type === 'sim') return <SimBlockView block={block} />
  if (block.type === 'steps') return <StepsBlockView block={block} />
  if (block.type === 'chart') return <ChartBlockView block={block} />
  if (block.type === 'quiz') return <QuizBlockView block={block} />
  if (block.type === 'flashcards') return <FlashcardsBlockView block={block} />
  if (block.type === 'exercise') return <ExerciseBlockView block={block} />
  if (block.type === 'checklist') return <ChecklistBlockView block={block} />
  if (block.type === 'timeline') return <TimelineBlockView block={block} />

  if (block.type === 'stats') {
    return (
      <div className="ip-stats" data-count={block.items.length}>
        {block.items.map((item, i) => (
          <div key={`${item.label}-${i}`} className="ip-stat">
            <MathText as="p" className="ip-stat-value" text={item.value} />
            <MathText as="p" className="ip-stat-label" text={item.label} />
          </div>
        ))}
      </div>
    )
  }

  if (block.type === 'table') {
    return (
      <figure className="ip-table-fig">
        <div className="ip-table-wrap" tabIndex={0}>
          <table className="ip-table">
            {block.caption ? (
              <caption>
                <MathText text={block.caption} />
              </caption>
            ) : null}
            <thead>
              <tr>
                {block.columns.map((c, i) => (
                  <th key={i} scope="col">
                    <MathText text={c} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci}>
                      <MathText text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </figure>
    )
  }

  if (block.type === 'image') {
    return (
      <figure className="ip-image">
        {}
        <img src={block.src} alt={plainText(block.alt)} loading="lazy" />
        {block.caption ? (
          <MathText as="figcaption" className="ip-caption" text={block.caption} />
        ) : null}
      </figure>
    )
  }

  return null
}

export { IntentBadge }
