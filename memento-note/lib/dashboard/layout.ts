/**
 * The home page has three fixed tiers (today's sentence with the next meeting or reminder,
 * "To sort", "Resume"). Everything else sits behind "Customise", off by default.
 * Changing the version resets every account to this preset.
 */
export const DASHBOARD_LAYOUT_VERSION = 8 as const

/** Modules that show what the AI found: hidden (one invitation instead) until the AI consent is given. */
export const AI_DASHBOARD_WIDGET_IDS: ReadonlySet<DashboardWidgetId> = new Set<DashboardWidgetId>([
  'next-paths',
  'intelligence',
  'mind-map',
  'agents',
  'sentiment',
  'stats',
  'link-suggestions',
  'bridges',
])

export type DashboardWidgetId =
  | 'capture'
  | 'next-paths'
  | 'resume'
  | 'intelligence'
  | 'reminders'
  | 'mind-map'
  | 'agents'
  | 'sentiment'
  | 'inbox'
  | 'revision'
  | 'stats'
  | 'agent-activity'
  | 'gmail'
  | 'activity'
  | 'pinned'
  | 'daily-review'
  | 'open-loops'
  | 'daily-note'
  | 'link-suggestions'
  | 'bridges'
  | 'flashcards-progress'

type DashboardWidgetZone = 'full' | 'main' | 'side'

type DashboardWidgetCategory = 'essential' | 'paths' | 'cognition' | 'productivity' | 'agents'

/** Width of a block in the home grid: 1 or 2 cells. */
export type DashboardWidgetSize = 1 | 2

export interface DashboardWidgetPlacement {
  id: DashboardWidgetId
  visible: boolean
  order: number
  /** Former zone: only a hint for the default size now (main = 2 cells, side = 1 cell). */
  zone: DashboardWidgetZone
  /** Chosen width; absent from layouts saved before the grid (default derived from the zone). */
  size?: DashboardWidgetSize
}

export interface DashboardLayout {
  version: typeof DASHBOARD_LAYOUT_VERSION
  widgets: DashboardWidgetPlacement[]
}

export const DASHBOARD_WIDGET_META: Record<
  DashboardWidgetId,
  {
    required: boolean
    zone: DashboardWidgetZone
    category: DashboardWidgetCategory
    defaultVisible: boolean
  }
> = {
  capture: { required: true, zone: 'full', category: 'essential', defaultVisible: true },
  inbox: { required: true, zone: 'full', category: 'essential', defaultVisible: true },
  resume: { required: true, zone: 'full', category: 'essential', defaultVisible: true },
  'next-paths': { required: false, zone: 'main', category: 'paths', defaultVisible: false },
  intelligence: { required: false, zone: 'main', category: 'cognition', defaultVisible: false },
  reminders: { required: false, zone: 'side', category: 'productivity', defaultVisible: false },
  'mind-map': { required: false, zone: 'main', category: 'cognition', defaultVisible: false },
  agents: { required: false, zone: 'side', category: 'agents', defaultVisible: false },
  sentiment: { required: false, zone: 'side', category: 'agents', defaultVisible: false },
  revision: { required: false, zone: 'side', category: 'productivity', defaultVisible: false },
  stats: { required: false, zone: 'side', category: 'cognition', defaultVisible: false },
  'agent-activity': { required: false, zone: 'side', category: 'agents', defaultVisible: false },
  gmail: { required: false, zone: 'side', category: 'productivity', defaultVisible: false },
  activity: { required: false, zone: 'main', category: 'cognition', defaultVisible: false },
  pinned: { required: false, zone: 'side', category: 'cognition', defaultVisible: false },
  'daily-review': { required: false, zone: 'side', category: 'paths', defaultVisible: false },
  'open-loops': { required: false, zone: 'side', category: 'paths', defaultVisible: false },
  'daily-note': { required: false, zone: 'side', category: 'paths', defaultVisible: false },
  'link-suggestions': { required: false, zone: 'main', category: 'paths', defaultVisible: false },
  bridges: { required: false, zone: 'main', category: 'cognition', defaultVisible: false },
  'flashcards-progress': {
    required: false,
    zone: 'side',
    category: 'productivity',
    defaultVisible: false,
  },
}

export const DASHBOARD_CATEGORY_ORDER: DashboardWidgetCategory[] = [
  'essential',
  'paths',
  'cognition',
  'productivity',
  'agents',
]

const DEFAULT_DASHBOARD_LAYOUT: DashboardLayout = {
  version: DASHBOARD_LAYOUT_VERSION,
  widgets: [
    // The three tiers, always shown (the day's sentence and the meeting are not modules).
    { id: 'capture', visible: true, order: 0, zone: 'full' },
    { id: 'inbox', visible: true, order: 1, zone: 'full' },
    { id: 'resume', visible: true, order: 2, zone: 'full' },
    // "Customise": main column
    { id: 'next-paths', visible: false, order: 3, zone: 'main' },
    { id: 'intelligence', visible: false, order: 4, zone: 'main' },
    { id: 'activity', visible: false, order: 5, zone: 'main' },
    { id: 'mind-map', visible: false, order: 6, zone: 'main' },
    { id: 'link-suggestions', visible: false, order: 7, zone: 'main' },
    { id: 'bridges', visible: false, order: 8, zone: 'main' },
    // "Customise": side column
    { id: 'reminders', visible: false, order: 9, zone: 'side' },
    { id: 'flashcards-progress', visible: false, order: 10, zone: 'side' },
    { id: 'pinned', visible: false, order: 11, zone: 'side' },
    { id: 'agents', visible: false, order: 12, zone: 'side' },
    // Opt-in: it runs a billed AI call each time the dashboard is shown.
    { id: 'sentiment', visible: false, order: 13, zone: 'side' },
    { id: 'revision', visible: false, order: 14, zone: 'side' },
    { id: 'stats', visible: false, order: 15, zone: 'side' },
    { id: 'daily-review', visible: false, order: 16, zone: 'side' },
    { id: 'agent-activity', visible: false, order: 17, zone: 'side' },
    { id: 'gmail', visible: false, order: 18, zone: 'side' },
    { id: 'open-loops', visible: false, order: 20, zone: 'side' },
    { id: 'daily-note', visible: false, order: 21, zone: 'side' },
  ],
}

/** Fresh clone, so useState never mutates the shared constant. */
export function getDefaultDashboardLayout(): DashboardLayout {
  return structuredClone(DEFAULT_DASHBOARD_LAYOUT)
}

export function resetDashboardLayout(): DashboardLayout {
  return getDefaultDashboardLayout()
}

const ALL_WIDGET_IDS = Object.keys(DASHBOARD_WIDGET_META) as DashboardWidgetId[]

const LEGACY_SPAN_ZONE: Record<string, DashboardWidgetZone> = {
  full: 'full',
  large: 'main',
  medium: 'main',
  small: 'side',
  compact: 'side',
}

function isValidSize(size: unknown): size is DashboardWidgetSize {
  return size === 1 || size === 2
}

/** Default size: blocks of the former main zone take 2 cells, side blocks 1. */
function defaultWidgetSize(zone: DashboardWidgetZone): DashboardWidgetSize {
  return zone === 'main' ? 2 : 1
}

function isValidZone(zone: unknown): zone is DashboardWidgetZone {
  return zone === 'full' || zone === 'main' || zone === 'side'
}

function legacyZoneFromItem(
  item: Record<string, unknown>,
  id: DashboardWidgetId,
): DashboardWidgetZone {
  if (isValidZone(item.zone)) return item.zone
  const span = item.span
  if (typeof span === 'string' && LEGACY_SPAN_ZONE[span]) return LEGACY_SPAN_ZONE[span]
  return DASHBOARD_WIDGET_META[id].zone
}

export function normalizeDashboardLayout(raw: unknown): DashboardLayout {
  if (!raw || typeof raw !== 'object') return getDefaultDashboardLayout()

  const data = raw as Partial<DashboardLayout> & { version?: number }
  if (!Array.isArray(data.widgets) || data.widgets.length === 0) return getDefaultDashboardLayout()

  // Outdated, empty or unknown-version layout: use the current preset
  const incomingVersion = typeof data.version === 'number' ? data.version : 0
  if (incomingVersion !== DASHBOARD_LAYOUT_VERSION) {
    return getDefaultDashboardLayout()
  }

  const byId = new Map<DashboardWidgetId, DashboardWidgetPlacement>()

  for (const item of data.widgets) {
    if (!item || typeof item !== 'object') continue
    const id = (item as DashboardWidgetPlacement).id
    if (!ALL_WIDGET_IDS.includes(id)) continue
    const meta = DASHBOARD_WIDGET_META[id]
    const zone = legacyZoneFromItem(item as unknown as Record<string, unknown>, id)
    const rawSize = (item as { size?: unknown }).size
    byId.set(id, {
      id,
      visible: meta.required ? true : Boolean((item as DashboardWidgetPlacement).visible),
      order: Number.isFinite((item as DashboardWidgetPlacement).order)
        ? Number((item as DashboardWidgetPlacement).order)
        : 0,
      zone,
      size: isValidSize(rawSize) ? rawSize : defaultWidgetSize(zone),
    })
  }

  for (const id of ALL_WIDGET_IDS) {
    if (!byId.has(id)) {
      const meta = DASHBOARD_WIDGET_META[id]
      const fallback = DEFAULT_DASHBOARD_LAYOUT.widgets.find((w) => w.id === id)
      byId.set(id, {
        id,
        visible: meta.defaultVisible,
        order: fallback?.order ?? 99,
        zone: meta.zone,
        size: defaultWidgetSize(meta.zone),
      })
    }
  }

  const widgets = [...byId.values()]
    .sort((a, b) => a.order - b.order)
    .map((w, index) => ({ ...w, order: index }))

  const layout = { version: DASHBOARD_LAYOUT_VERSION, widgets }
  const visibleCount = layout.widgets.filter((w) => w.visible).length
  if (visibleCount === 0) return getDefaultDashboardLayout()

  return layout
}

/** The three top blocks: fixed, outside the grid. */
export const FIXED_DASHBOARD_WIDGET_IDS: ReadonlySet<DashboardWidgetId> =
  new Set<DashboardWidgetId>(['capture', 'inbox', 'resume'])

/**
 * Moves `activeId` to the place of `overId` in the grid (a single order for all added
 * blocks, whatever their former zone). Fixed blocks do not move.
 */
export function reorderWidgets(
  layout: DashboardLayout,
  activeId: DashboardWidgetId,
  overId: DashboardWidgetId,
): DashboardLayout {
  if (FIXED_DASHBOARD_WIDGET_IDS.has(activeId) || FIXED_DASHBOARD_WIDGET_IDS.has(overId))
    return layout

  const movable = layout.widgets
    .filter((w) => w.visible && !FIXED_DASHBOARD_WIDGET_IDS.has(w.id))
    .sort((a, b) => a.order - b.order)
  const activeIdx = movable.findIndex((w) => w.id === activeId)
  const overIdx = movable.findIndex((w) => w.id === overId)
  if (activeIdx === -1 || overIdx === -1 || activeIdx === overIdx) return layout

  // The same ranks (`order`) are redistributed: hidden blocks keep their place.
  const slots = movable.map((w) => w.order)
  const next = [...movable]
  const [moved] = next.splice(activeIdx, 1)
  next.splice(overIdx, 0, moved)
  const orderMap = new Map(next.map((w, i) => [w.id, slots[i]]))

  return {
    ...layout,
    widgets: layout.widgets.map((w) =>
      orderMap.has(w.id) ? { ...w, order: orderMap.get(w.id)! } : w,
    ),
  }
}

export function widgetSize(layout: DashboardLayout, id: DashboardWidgetId): DashboardWidgetSize {
  const placement = layout.widgets.find((w) => w.id === id)
  if (placement && isValidSize(placement.size)) return placement.size
  return defaultWidgetSize(placement?.zone ?? DASHBOARD_WIDGET_META[id].zone)
}

export function setWidgetSize(
  layout: DashboardLayout,
  id: DashboardWidgetId,
  size: DashboardWidgetSize,
): DashboardLayout {
  if (FIXED_DASHBOARD_WIDGET_IDS.has(id)) return layout
  return {
    ...layout,
    widgets: layout.widgets.map((w) => (w.id === id ? { ...w, size } : w)),
  }
}

export function setWidgetVisibility(
  layout: DashboardLayout,
  id: DashboardWidgetId,
  visible: boolean,
): DashboardLayout {
  if (DASHBOARD_WIDGET_META[id].required && !visible) return layout
  return {
    ...layout,
    widgets: layout.widgets.map((w) => (w.id === id ? { ...w, visible } : w)),
  }
}

export function visibleWidgets(layout: DashboardLayout): DashboardWidgetPlacement[] {
  return layout.widgets.filter((w) => w.visible).sort((a, b) => a.order - b.order)
}

export function catalogByCategory(
  layout: DashboardLayout,
): Record<DashboardWidgetCategory, DashboardWidgetId[]> {
  const result = Object.fromEntries(
    DASHBOARD_CATEGORY_ORDER.map((c) => [c, [] as DashboardWidgetId[]]),
  ) as Record<DashboardWidgetCategory, DashboardWidgetId[]>

  for (const id of ALL_WIDGET_IDS) {
    result[DASHBOARD_WIDGET_META[id].category].push(id)
  }

  for (const cat of DASHBOARD_CATEGORY_ORDER) {
    result[cat].sort((a, b) => {
      const aVis = layout.widgets.find((w) => w.id === a)?.visible ? 0 : 1
      const bVis = layout.widgets.find((w) => w.id === b)?.visible ? 0 : 1
      if (aVis !== bVis) return aVis - bVis
      return a.localeCompare(b)
    })
  }

  return result
}

export function isWidgetVisible(layout: DashboardLayout, id: DashboardWidgetId): boolean {
  return (
    layout.widgets.find((w) => w.id === id)?.visible ?? DASHBOARD_WIDGET_META[id].defaultVisible
  )
}
