/**
 * Deterministic repairs for LLM-produced Interactive Demo JSON
 * before Zod/semantic validation (common shape/id mistakes).
 */

import {
  ANNOTATION_KINDS,
  CHART_TYPES,
  FORBIDDEN_COLOR_RE,
  INTENT_IDS,
  PATTERN_IDS,
  SCOPE_IDS,
  TRANSITIONS,
} from './constants'
import { parseLooseNumber } from './loose-number'

const INTENT_SET = new Set<string>(INTENT_IDS)
const PATTERN_SET = new Set<string>(PATTERN_IDS)
const SCOPE_SET = new Set<string>(SCOPE_IDS)
const ANN_KIND_SET = new Set<string>(ANNOTATION_KINDS)
const CHART_TYPE_SET = new Set<string>(CHART_TYPES)
const TRANSITION_SET = new Set<string>(TRANSITIONS)

const PANEL_TYPE_ALIASES: Record<string, string> = {
  svg: 'svg-scene',
  svg_scene: 'svg-scene',
  'svg-scene': 'svg-scene',
  graph: 'svg-scene',
  diagram: 'svg-scene',
  nodes: 'svg-scene',
  chart: 'chart',
  charts: 'chart',
  line: 'chart',
  bar: 'chart',
  area: 'chart',
  heatmap: 'heatmap-matrix',
  heatmap_matrix: 'heatmap-matrix',
  'heatmap-matrix': 'heatmap-matrix',
  matrix: 'heatmap-matrix',
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function stripForbiddenColorsDeep(value: unknown): unknown {
  if (typeof value === 'string') {
    return FORBIDDEN_COLOR_RE.test(value) ? undefined : value
  }
  if (Array.isArray(value)) {
    return value.map(stripForbiddenColorsDeep).filter((x) => x !== undefined)
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) {
      // Keep human strings even if they mention a color in prose
      if (
        k === 'speak' ||
        k === 'title' ||
        k === 'text' ||
        k === 'disclaimer' ||
        k === 'label' ||
        k === 'rowLabels' ||
        k === 'colLabels' ||
        k === 'lang'
      ) {
        out[k] = v
        continue
      }
      const cleaned = stripForbiddenColorsDeep(v)
      if (cleaned !== undefined) out[k] = cleaned
    }
    return out
  }
  return value
}

function normalizeIntent(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  if (INTENT_SET.has(v)) return v
  return 'highlight'
}

function normalizePattern(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  if (PATTERN_SET.has(v)) return v
  const camel = v.replace(/[-_\s]+(.)/g, (_, c: string) => c.toUpperCase())
  if (PATTERN_SET.has(camel)) return camel
  return 'spotlightTour'
}

function normalizeScope(v: unknown): string {
  if (typeof v === 'string' && SCOPE_SET.has(v)) return v
  return 'act'
}

/**
 * Chart payload from whatever shape the model used. Values are READ (« 40 % » → 40, unit %),
 * never replaced: a series with one unreadable value is dropped whole, and no series → no chart.
 */
export function normalizeChartPayload(
  panel: Record<string, unknown>,
  payload: Record<string, unknown>,
): Record<string, unknown> | null {
  const chartTypeRaw = payload.chartType ?? panel.chartType
  const chartType =
    typeof chartTypeRaw === 'string' && CHART_TYPE_SET.has(chartTypeRaw) ? chartTypeRaw : 'bar'

  let categories: string[] | undefined
  const catRaw = payload.categories ?? payload.labels ?? payload.xLabels ?? payload.x
  if (
    Array.isArray(catRaw) &&
    catRaw.length > 0 &&
    catRaw.every((c) => typeof c === 'string' || typeof c === 'number')
  ) {
    categories = catRaw.map(String)
  }

  const units = new Set<string>()
  /** Values of one series, plus the labels carried by [{label, value}] items. */
  const readValues = (raw: unknown): { values: number[]; labels: string[] } | null => {
    if (!Array.isArray(raw) || raw.length === 0) return null
    const values: number[] = []
    const labels: string[] = []
    for (const item of raw) {
      const rec = asRecord(item)
      const cell = rec ? (rec.value ?? rec.y ?? rec.v) : item
      const n = parseLooseNumber(cell)
      if (!n) return null
      if (n.unit) units.add(n.unit)
      values.push(n.value)
      const lab = rec ? (rec.label ?? rec.name ?? rec.x) : undefined
      if (typeof lab === 'string' || typeof lab === 'number') labels.push(String(lab))
    }
    return { values, labels: labels.length === values.length ? labels : [] }
  }

  const series: Record<string, unknown>[] = []
  const rawSeries = Array.isArray(payload.series) ? payload.series : []
  for (const [si, s] of rawSeries.entries()) {
    const ser = asRecord(s)
    if (!ser) continue
    const read = readValues(ser.values ?? ser.data ?? ser.points)
    if (!read) continue
    if (!categories && read.labels.length) categories = read.labels
    series.push({
      id: typeof ser.id === 'string' && ser.id.trim() ? ser.id.trim() : `s${si + 1}`,
      ...(typeof ser.label === 'string' && ser.label.trim()
        ? { label: ser.label.trim() }
        : typeof ser.name === 'string' && ser.name.trim()
          ? { label: ser.name.trim() }
          : {}),
      values: read.values,
      ...(normalizeIntent(ser.intent) ? { intent: normalizeIntent(ser.intent) } : {}),
    })
  }

  // payload.data = [{label, value}] — a single series
  if (series.length === 0 && Array.isArray(payload.data)) {
    const read = readValues(payload.data)
    if (read) {
      if (!categories && read.labels.length) categories = read.labels
      series.push({ id: 's1', values: read.values })
    }
  }
  if (series.length === 0) return null
  // One value is not a chart.
  if ((series[0]!.values as number[]).length < 2) return null

  const seen = new Set<string>()
  for (const [i, s] of series.entries()) {
    let id = String(s.id)
    if (seen.has(id)) id = `${id}.${i + 1}`
    seen.add(id)
    s.id = id
  }

  const len = (series[0]!.values as number[]).length
  if (
    categories &&
    (categories.length !== len || series.some((s) => (s.values as number[]).length !== len))
  ) {
    categories = undefined
  }
  const unitRaw =
    typeof payload.unit === 'string' && payload.unit.trim() ? payload.unit.trim() : undefined
  const unit = unitRaw ?? (units.size === 1 ? [...units][0] : undefined)

  return {
    chartType,
    series,
    ...(categories ? { categories } : {}),
    ...(unit ? { unit } : {}),
  }
}

function normalizePanel(panel: unknown, index: number): Record<string, unknown> | null {
  const p = asRecord(panel)
  if (!p) return null

  const rawType = String(p.type ?? '')
  const type = PANEL_TYPE_ALIASES[rawType] || PANEL_TYPE_ALIASES[rawType.toLowerCase()]
  if (!type) return null

  const id = typeof p.id === 'string' && p.id.trim() ? p.id.trim() : `panel.${index + 1}`

  let payload = asRecord(p.payload) ?? {}

  if (type === 'svg-scene') {
    let nodes = Array.isArray(payload.nodes) ? payload.nodes : []
    if (nodes.length === 0 && Array.isArray(p.nodes)) nodes = p.nodes
    const seenNodeIds = new Set<string>()
    nodes = nodes
      .map((n, ni) => {
        const node = asRecord(n)
        if (!node) return null
        const nid = typeof node.id === 'string' && node.id.trim() ? node.id.trim() : `n${ni + 1}`
        if (seenNodeIds.has(nid)) return null
        seenNodeIds.add(nid)
        return {
          id: nid,
          ...(typeof node.label === 'string' && node.label.trim()
            ? { label: node.label.trim() }
            : {}),
          ...(normalizeIntent(node.intent) ? { intent: normalizeIntent(node.intent) } : {}),
        }
      })
      .filter(Boolean)

    // A diagram needs at least two things to relate — nothing is invented to reach that.
    if (nodes.length < 2) return null

    const nodeIds = new Set((nodes as { id: string }[]).map((n) => n.id))
    const rawEdges = Array.isArray(payload.edges) ? payload.edges : []
    const seenEdgeIds = new Set<string>()
    const edges = rawEdges
      .map((e, ei) => {
        const edge = asRecord(e)
        if (!edge) return null
        const from = String(edge.from ?? '')
        const to = String(edge.to ?? '')
        if (!nodeIds.has(from) || !nodeIds.has(to) || from === to) return null
        let eid = typeof edge.id === 'string' && edge.id.trim() ? edge.id.trim() : `e${ei + 1}`
        if (seenEdgeIds.has(eid) || nodeIds.has(eid)) eid = `${eid}.${ei + 1}`
        seenEdgeIds.add(eid)
        return {
          id: eid,
          from,
          to,
          ...(edge.style === 'dashed' || edge.style === 'solid' ? { style: edge.style } : {}),
          ...(typeof edge.weight === 'number' ? { weight: edge.weight } : {}),
          ...(normalizeIntent(edge.intent) ? { intent: normalizeIntent(edge.intent) } : {}),
        }
      })
      .filter(Boolean)
    // Edges pointing at nodes that do not exist are dropped; if that leaves
    // nothing of a diagram that WAS about relations, the scene is dropped too.
    if (rawEdges.length > 0 && edges.length === 0) return null
    if (rawEdges.length > 2 && edges.length < rawEdges.length / 2) return null

    payload = { nodes, ...(edges.length ? { edges } : {}) }
  } else if (type === 'chart') {
    const chart = normalizeChartPayload(p, payload)
    if (!chart) return null
    payload = chart
  } else if (type === 'heatmap-matrix') {
    const values = Array.isArray(payload.values) ? payload.values : []
    // Every cell must be a real number: padding with 0 would be inventing data.
    const matrix: number[][] = []
    for (const row of values) {
      if (!Array.isArray(row) || row.length === 0) return null
      const outRow: number[] = []
      for (const cell of row) {
        const n = parseLooseNumber(cell)
        if (!n) return null
        outRow.push(n.value)
      }
      matrix.push(outRow)
    }
    if (matrix.length === 0) return null
    const cols = matrix[0]!.length
    if (matrix.some((r) => r.length !== cols)) return null
    const rows = matrix.length
    const labelsOk = (l: unknown, n: number): string[] | undefined =>
      Array.isArray(l) &&
      l.length === n &&
      l.every((x) => typeof x === 'string' || typeof x === 'number')
        ? l.map(String)
        : undefined
    const triangular =
      payload.triangular === 'lower' ||
      payload.triangular === 'upper' ||
      payload.triangular === 'none'
        ? payload.triangular
        : undefined
    const rowLabels = labelsOk(payload.rowLabels, rows)
    const colLabels = labelsOk(payload.colLabels, cols)
    payload = {
      rows,
      cols,
      values: matrix,
      ...(triangular ? { triangular } : {}),
      ...(rowLabels ? { rowLabels } : {}),
      ...(colLabels ? { colLabels } : {}),
    }
  }

  return { id, type, payload }
}

function normalizeScene(scene: unknown): Record<string, unknown> | null {
  const s = asRecord(scene)
  if (!s) return null
  const rawPanels = Array.isArray(s.panels) ? s.panels : []
  const panels = rawPanels
    .map((p, i) => normalizePanel(p, i))
    .filter(Boolean)
    .slice(0, 2) as Record<string, unknown>[]

  // No usable panel → no scene (a placeholder diagram would be invented content).
  if (panels.length === 0) return null

  return {
    ...(typeof s.id === 'string' && s.id.trim() ? { id: s.id.trim() } : {}),
    panels,
  }
}

function normalizeStep(
  step: unknown,
  actId: string,
  stepIndex: number,
): Record<string, unknown> | null {
  const st = asRecord(step)
  if (!st) return null

  // A step without narration says nothing: it is dropped, not filled with a stock phrase.
  const speak = typeof st.speak === 'string' ? st.speak.trim() : ''
  if (!speak) return null

  const id = `${actId}.s${stepIndex + 1}`

  const pointTo = Array.isArray(st.pointTo) ? st.pointTo.map(String).filter(Boolean) : undefined

  const reveal = Array.isArray(st.reveal)
    ? st.reveal
        .map((r) => {
          const rev = asRecord(r)
          if (!rev || !Array.isArray(rev.ids) || rev.ids.length === 0) return null
          return {
            ids: rev.ids.map(String).filter(Boolean),
            scope: normalizeScope(rev.scope),
          }
        })
        .filter(Boolean)
    : undefined

  let annotate = Array.isArray(st.annotate)
    ? st.annotate
        .map((a) => {
          const ann = asRecord(a)
          if (!ann || !Array.isArray(ann.targetIds) || ann.targetIds.length === 0) return null
          const kind =
            typeof ann.kind === 'string' && ANN_KIND_SET.has(ann.kind) ? ann.kind : 'callout'
          return {
            kind,
            targetIds: ann.targetIds.map(String).filter(Boolean),
            scope: normalizeScope(ann.scope),
            ...(typeof ann.text === 'string' ? { text: ann.text } : {}),
            ...(normalizeIntent(ann.intent) ? { intent: normalizeIntent(ann.intent) } : {}),
          }
        })
        .filter(Boolean)
    : undefined

  // Drop annotate targets that also appear in pointTo (semantic hard reject)
  if (annotate && pointTo?.length) {
    const pt = new Set(pointTo)
    const filtered = annotate
      .map((a) => {
        if (!a) return null
        const ann = a as {
          targetIds: string[]
          kind: string
          scope: string
          text?: string
          intent?: string
        }
        const targetIds = ann.targetIds.filter((id) => !pt.has(id))
        if (targetIds.length === 0) return null
        return { ...ann, targetIds }
      })
      .filter(Boolean) as NonNullable<(typeof annotate)[number]>[]
    annotate = filtered.length ? filtered : undefined
  }

  return {
    id,
    speak,
    ...(st.pattern !== undefined ? { pattern: normalizePattern(st.pattern) } : {}),
    ...(pointTo?.length ? { pointTo } : {}),
    ...(reveal?.length ? { reveal } : {}),
    ...(annotate?.length ? { annotate } : {}),
  }
}

function collectElementIdsFromScene(scene: Record<string, unknown>): {
  ids: Set<string>
  wildcardAllowed: boolean
  firstId?: string
} {
  const ids = new Set<string>()
  let wildcardAllowed = false
  const panels = Array.isArray(scene.panels) ? scene.panels : []
  for (const panel of panels) {
    const p = asRecord(panel)
    if (!p) continue
    const payload = asRecord(p.payload) ?? {}
    if (p.type === 'svg-scene') {
      wildcardAllowed = true
      for (const n of Array.isArray(payload.nodes) ? payload.nodes : []) {
        const node = asRecord(n)
        if (node && typeof node.id === 'string') ids.add(node.id)
      }
      for (const e of Array.isArray(payload.edges) ? payload.edges : []) {
        const edge = asRecord(e)
        if (edge && typeof edge.id === 'string') ids.add(edge.id)
      }
    } else if (p.type === 'chart') {
      wildcardAllowed = true
      for (const s of Array.isArray(payload.series) ? payload.series : []) {
        const ser = asRecord(s)
        if (ser && typeof ser.id === 'string') ids.add(ser.id)
      }
    } else if (p.type === 'heatmap-matrix') {
      wildcardAllowed = true
      const rows = Number(payload.rows) || 0
      const cols = Number(payload.cols) || 0
      const triangular = payload.triangular
      for (let r = 1; r <= rows; r++) {
        for (let c = 1; c <= cols; c++) {
          if (triangular === 'lower' && c > r) continue
          if (triangular === 'upper' && c < r) continue
          ids.add(`r${r}.c${c}`)
        }
      }
    }
  }
  return { ids, wildcardAllowed, firstId: ids.values().next().value }
}

function filterStepRefs(
  step: Record<string, unknown>,
  elementIds: Set<string>,
  wildcardAllowed: boolean,
): Record<string, unknown> {
  const filterId = (id: string) => (id === '*' ? wildcardAllowed : elementIds.has(id))

  if (Array.isArray(step.pointTo)) {
    const pointTo = (step.pointTo as string[]).filter((id) => elementIds.has(id))
    if (pointTo.length) step.pointTo = pointTo
    else delete step.pointTo
  }

  if (Array.isArray(step.reveal)) {
    const reveal = (step.reveal as { ids: string[]; scope: string }[])
      .map((r) => ({
        ...r,
        ids: r.ids.filter(filterId),
      }))
      .filter((r) => r.ids.length > 0)
    if (reveal.length) step.reveal = reveal
    else delete step.reveal
  }

  if (Array.isArray(step.annotate)) {
    const annotate = (step.annotate as { targetIds: string[]; [k: string]: unknown }[])
      .map((a) => ({
        ...a,
        targetIds: a.targetIds.filter((id) => elementIds.has(id)),
      }))
      .filter((a) => a.targetIds.length > 0)
    if (annotate.length) step.annotate = annotate
    else delete step.annotate
  }

  return step
}

function normalizeAct(
  act: unknown,
  actIndex: number,
  defaultScene: Record<string, unknown>,
): Record<string, unknown> | null {
  const a = asRecord(act)
  if (!a) return null
  const actId = `a${actIndex + 1}`
  const title = typeof a.title === 'string' && a.title.trim() ? a.title.trim() : undefined

  const scene = a.scene ? normalizeScene(a.scene) : undefined
  // An act that announces its own scene but whose scene is unusable cannot be played.
  if (a.scene && !scene) return null
  const activeScene = scene ?? defaultScene
  const { ids, wildcardAllowed } = collectElementIdsFromScene(activeScene)

  const rawSteps = Array.isArray(a.steps) ? a.steps : []
  let steps = rawSteps
    .map((s) => normalizeStep(s, actId, 0))
    .filter(Boolean)
    .slice(0, 12) as Record<string, unknown>[]

  // Sequential ids once empty steps are gone
  steps = steps.map((st, i) => ({ ...st, id: `${actId}.s${i + 1}` }))
  steps = steps.map((s) => filterStepRefs(s, ids, wildcardAllowed))

  if (steps.length === 0) return null

  return {
    id: actId,
    ...(title ? { title } : {}),
    ...(a.pattern !== undefined ? { pattern: normalizePattern(a.pattern) } : {}),
    ...(typeof a.transition === 'string' && TRANSITION_SET.has(a.transition)
      ? { transition: a.transition }
      : {}),
    ...(scene ? { scene } : {}),
    steps,
  }
}

/**
 * Best-effort shape fix so Zod + semantic validate can succeed on near-valid LLM output.
 */
export function normalizeInteractiveDemoCandidate(
  input: unknown,
  lang = 'fr',
): Record<string, unknown> | null {
  const root = asRecord(input)
  if (!root) return null

  let demo = stripForbiddenColorsDeep(root) as Record<string, unknown>
  demo = asRecord(demo) ?? root

  const safeLang =
    typeof lang === 'string' && /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(lang) ? lang : 'fr'

  demo.schemaVersion = 1
  demo.lang =
    typeof demo.lang === 'string' && /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(demo.lang)
      ? demo.lang
      : safeLang

  if (typeof demo.id !== 'string' || !demo.id.trim()) {
    demo.id = 'demo.generated'
  }

  if (typeof demo.disclaimer !== 'string' || !demo.disclaimer.trim()) {
    delete demo.disclaimer
  }

  const scene = normalizeScene(demo.scene)
  if (!scene) return null
  demo.scene = scene

  const rawActs = Array.isArray(demo.acts) ? demo.acts : []
  const acts = rawActs
    .map((a, i) => normalizeAct(a, i, scene))
    .filter(Boolean)
    .slice(0, 8) as Record<string, unknown>[]
  // Re-number act ids (steps carry their act id) after dropped acts
  if (acts.length === 0) return null

  demo.acts = acts.map((act, i) => {
    const id = `a${i + 1}`
    return {
      ...act,
      id,
      steps: (act.steps as Record<string, unknown>[]).map((st, si) => ({
        ...st,
        id: `${id}.s${si + 1}`,
      })),
    }
  })
  return demo
}
