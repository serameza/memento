import type { ANNOTATION_KINDS, INTENT_IDS, PATTERN_IDS, SCOPE_IDS, TRANSITIONS } from './constants'

export type PatternId = (typeof PATTERN_IDS)[number]
export type IntentId = (typeof INTENT_IDS)[number]
export type ScopeId = (typeof SCOPE_IDS)[number]
export type AnnotationKind = (typeof ANNOTATION_KINDS)[number]
export type TransitionId = (typeof TRANSITIONS)[number]

export type RevealSpec = {
  ids: string[]
  scope: ScopeId
}

export type Annotation = {
  kind: AnnotationKind
  targetIds: string[]
  scope: ScopeId
  text?: string
  intent?: IntentId
}

export type DemoStep = {
  id: string
  speak: string
  pattern?: PatternId
  pointTo?: string[]
  reveal?: RevealSpec[]
  annotate?: Annotation[]
}

type SvgNode = {
  id: string
  label?: string
  intent?: IntentId
}

type SvgEdge = {
  id: string
  from: string
  to: string
  style?: 'solid' | 'dashed'
  weight?: number
  intent?: IntentId
}

export type SvgScenePayload = {
  nodes: SvgNode[]
  edges?: SvgEdge[]
}

export type ChartSeries = {
  id: string
  label?: string
  values: number[]
  intent?: IntentId
}

export type ChartPayload = {
  chartType: 'line' | 'bar' | 'area'
  series: ChartSeries[]
  /** Category label of each value (x axis). Same length as every series, or absent. */
  categories?: string[]
  /** Unit shown with the values (« % », « °C »…). */
  unit?: string
}

export type HeatmapPayload = {
  rows: number
  cols: number
  values: number[][]
  triangular?: 'lower' | 'upper' | 'none'
  rowLabels?: string[]
  colLabels?: string[]
}

export type Panel =
  | { id: string; type: 'svg-scene'; payload: SvgScenePayload }
  | { id: string; type: 'chart'; payload: ChartPayload }
  | { id: string; type: 'heatmap-matrix'; payload: HeatmapPayload }

export type DemoScene = {
  id?: string
  panels: Panel[]
}

export type DemoAct = {
  id: string
  title?: string
  scene?: DemoScene
  transition?: TransitionId
  pattern?: PatternId
  steps: DemoStep[]
}

export type InteractiveDemoV1 = {
  schemaVersion: 1
  id: string
  lang: string
  disclaimer?: string
  scene: DemoScene
  acts: DemoAct[]
}

export type ValidationIssue = {
  code: string
  path: string
  message: string
}

export type ValidationResult =
  { ok: true; demo: InteractiveDemoV1 } | { ok: false; issues: ValidationIssue[] }
