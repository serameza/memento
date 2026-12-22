'use client'

import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { RotateCcw } from 'lucide-react'
import type { GenericFormulaSim } from '@/lib/interactive-page'
import { parseSimExpr } from '@/lib/interactive-page/sim-eval'
import { intentColor } from '@/lib/interactive-demo/intent-colors'
import { useDarkMode } from '@/components/interactive-demo/demo-speak'
import { MathText } from '@/components/interactive-page/math-text'
import { usePageContext } from '@/components/interactive-page/page-context'
import { formatSimNumber, SimHeading, SimOutputCard, SimSlider } from './sim-controls'

const CURVE_SAMPLES = 60

type Env = Record<string, number>

/** Evaluate every computed quantity (chained, in order) for a set of parameter values. */
function evaluateAll(
  compiled: { id: string; parsed: ReturnType<typeof parseSimExpr> }[],
  params: Env,
): Env {
  const env: Env = { ...params }
  const out: Env = {}
  for (const c of compiled) {
    const v = 'message' in c.parsed ? NaN : c.parsed.evaluate(env)
    env[c.id] = v
    out[c.id] = v
  }
  return out
}

/** Generic slider-driven formula simulator (safe exprs, no eval). */
export function GenericFormulaView({ sim }: { sim: GenericFormulaSim; lang?: string }) {
  const dark = useDarkMode()
  const { labels, lang } = usePageContext()
  const defaults = useMemo(() => {
    const env: Env = {}
    for (const p of sim.params) env[p.id] = p.defaultValue
    return env
  }, [sim.params])
  const [values, setValues] = useState<Env>(defaults)

  const compiled = useMemo(
    () => sim.computed.map((c) => ({ id: c.id, parsed: parseSimExpr(c.expr) })),
    [sim.computed],
  )

  const results = useMemo(() => evaluateAll(compiled, values), [compiled, values])

  // Range of each result over the whole parameter box (corners): a gauge shows « where we are
  // between the smallest and the largest value this quantity can take », in its own unit.
  const ranges = useMemo(() => {
    const ids = sim.params.map((p) => p.id)
    const corners = 1 << ids.length
    const lo: Env = {}
    const hi: Env = {}
    for (const c of sim.computed) {
      lo[c.id] = Infinity
      hi[c.id] = -Infinity
    }
    for (let m = 0; m < corners; m++) {
      const env: Env = {}
      sim.params.forEach((p, i) => {
        env[p.id] = m & (1 << i) ? p.max : p.min
      })
      const r = evaluateAll(compiled, env)
      for (const c of sim.computed) {
        if (Number.isFinite(r[c.id])) {
          lo[c.id] = Math.min(lo[c.id]!, r[c.id]!)
          hi[c.id] = Math.max(hi[c.id]!, r[c.id]!)
        }
      }
    }
    return { lo, hi }
  }, [sim.params, sim.computed, compiled])

  const visual = sim.visual
  const curve = useMemo(() => {
    if (visual.kind !== 'curve') return null
    const xParam = sim.params.find((p) => p.id === visual.xParamId)
    const parsed = parseSimExpr(visual.expr)
    if (!xParam || 'message' in parsed) return null
    const fullEnv = { ...values, ...results }
    const pts: { x: number; y: number }[] = []
    for (let i = 0; i <= CURVE_SAMPLES; i++) {
      const x = xParam.min + ((xParam.max - xParam.min) * i) / CURVE_SAMPLES
      const y = parsed.evaluate({ ...fullEnv, [xParam.id]: x })
      if (Number.isFinite(y)) pts.push({ x: Number(x.toFixed(6)), y: Number(y.toFixed(6)) })
    }
    if (pts.length < 2) return null
    return { pts, xParam, currentX: values[xParam.id], currentY: parsed.evaluate(fullEnv) }
  }, [visual, sim.params, values, results])

  const accent = intentColor('highlight', dark)
  const gridStroke = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'
  const sameUnit = new Set(sim.computed.map((c) => c.unit ?? '')).size === 1
  const showBars = visual.kind === 'bars' && sameUnit
  const showGauges = visual.kind === 'gauges' || (visual.kind === 'bars' && !sameUnit)
  const isDefault = sim.params.every((p) => values[p.id] === p.defaultValue)
  const tick = { fontSize: 11, fill: dark ? '#a39c90' : '#6a655d' }

  return (
    <div className="ip-sim-body">
      {sim.intro ? <MathText as="p" className="ip-sim-intro" text={sim.intro} /> : null}
      <div className="ip-sim-grid">
        <div className="ip-sim-col">
          <div className="ip-sim-col-head">
            <SimHeading>{labels.parameters}</SimHeading>
            <button
              type="button"
              className="ip-icon-btn"
              onClick={() => setValues(defaults)}
              disabled={isDefault}
              aria-label={labels.resetValues}
              title={labels.resetValues}
            >
              <RotateCcw size={14} />
            </button>
          </div>
          <div className="ip-stack">
            {sim.params.map((p) => (
              <SimSlider
                key={p.id}
                symbol={p.symbol}
                label={p.label}
                unit={p.unit}
                min={p.min}
                max={p.max}
                step={p.step}
                value={values[p.id]!}
                intent={p.intent}
                onChange={(v) => setValues((s) => ({ ...s, [p.id]: v }))}
              />
            ))}
          </div>
        </div>

        <div className="ip-sim-col">
          <SimHeading>{labels.results}</SimHeading>

          {showGauges ? (
            <div className="ip-stack ip-gauges">
              {sim.computed.map((c) => {
                const v = results[c.id]!
                const lo = ranges.lo[c.id]!
                const hi = ranges.hi[c.id]!
                const frac = Number.isFinite(v) && hi > lo ? (v - lo) / (hi - lo) : 0
                const color = intentColor(c.intent ?? 'highlight', dark)
                return (
                  <div key={c.id} className="ip-gauge">
                    <div className="ip-gauge-row">
                      <MathText className="ip-gauge-label" text={c.label} />
                      <span className="ip-gauge-value" style={{ color }}>
                        {formatSimNumber(v, lang)}
                        {Number.isFinite(v) && c.unit ? ` ${c.unit}` : ''}
                      </span>
                    </div>
                    <div className="ip-gauge-track">
                      <div
                        className="ip-gauge-fill"
                        style={{
                          width: `${Math.max(2, Math.min(100, frac * 100))}%`,
                          backgroundColor: color,
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : null}

          {showBars ? (
            <div className="ip-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={sim.computed.map((c) => ({
                    name: c.label,
                    value: Number.isFinite(results[c.id]) ? results[c.id] : 0,
                  }))}
                  margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="name" tick={tick} axisLine={false} tickLine={false} />
                  <YAxis tick={tick} width={44} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(v) => formatSimNumber(Number(v), lang)} />
                  <Bar
                    dataKey="value"
                    fill={accent}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : null}

          {visual.kind === 'curve' && curve ? (
            <div className="ip-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={curve.pts} margin={{ top: 10, right: 12, left: 0, bottom: 18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis
                    dataKey="x"
                    type="number"
                    domain={[curve.xParam.min, curve.xParam.max]}
                    tick={tick}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => formatSimNumber(v, lang)}
                    label={
                      visual.xLabel
                        ? {
                            value: visual.xLabel,
                            position: 'insideBottom',
                            offset: -10,
                            fontSize: 11,
                            fill: tick.fill,
                          }
                        : undefined
                    }
                  />
                  <YAxis
                    tick={tick}
                    width={48}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => formatSimNumber(v, lang)}
                    label={
                      visual.yLabel
                        ? {
                            value: visual.yLabel,
                            angle: -90,
                            position: 'insideLeft',
                            fontSize: 11,
                            fill: tick.fill,
                          }
                        : undefined
                    }
                  />
                  <Tooltip
                    formatter={(v) => formatSimNumber(Number(v), lang)}
                    labelFormatter={(v) => formatSimNumber(Number(v), lang)}
                  />
                  <Line
                    type="monotone"
                    dataKey="y"
                    stroke={accent}
                    strokeWidth={2.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                  {Number.isFinite(curve.currentY) ? (
                    <ReferenceDot
                      x={curve.currentX}
                      y={curve.currentY}
                      r={5.5}
                      fill={accent}
                      stroke="var(--a-bg, #fff)"
                      strokeWidth={2}
                    />
                  ) : null}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : null}

          <div className="ip-out-grid">
            {sim.computed.map((c) => (
              <SimOutputCard
                key={c.id}
                symbol={c.symbol}
                label={c.label}
                value={results[c.id]!}
                unit={c.unit}
                intent={c.intent}
              />
            ))}
          </div>
        </div>
      </div>
      {sim.disclaimer ? <MathText as="p" className="ip-note" text={sim.disclaimer} /> : null}
    </div>
  )
}
