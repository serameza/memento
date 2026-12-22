'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import * as d3 from 'd3'
import { Maximize2, Minus, Plus, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getNotebookHue, hashString } from '@/lib/theme/notebook-colors'

/**
 * Theme map of the Connexions view.
 * Each theme is a pale halo in its hue with its notes as solid dots; thin lines join themes
 * that share a bridge note, and the bridge note in focus is a dashed teal curve with a label.
 * Interactions: click a theme to select it, click a dot to open the note, drag a theme to move
 * it (double-click puts it back), Ctrl/⌘ + wheel or pinch to zoom, drag the background to pan.
 */

interface MapNote {
  id: string
  title: string | null
  clusterId?: string | number | null
  isCentral?: boolean
}

interface MapCluster {
  id: string
  clusterId: number
  name?: string
  noteIds: string[]
}

interface MapBridge {
  noteId: string
  bridgeScore: number
  clustersConnected?: (string | number)[]
  note?: { title: string | null } | null
}

export interface NetworkGraphLabels {
  untitled: string
  noteCount: (count: number) => string
  themeFallback: (clusterId: number) => string
  percent: (score: number) => string
  mapLabel: string
  hint: string
  fitView: string
  zoomIn: string
  zoomOut: string
  filterPlaceholder: string
}

interface NetworkGraphProps {
  notes: MapNote[]
  clusters: MapCluster[]
  bridgeNotes: MapBridge[]
  onNoteSelect: (id: string) => void
  selectedClusterId?: string | null
  onClusterSelect?: (id: string | null) => void
  labels: NetworkGraphLabels
  /** Show the theme filter above this many themes (default 8). */
  filterThreshold?: number
  className?: string
}

/** One stable hue per theme, the same one as the Today ideas map. */
export function themeHue(clusterId: number) {
  return getNotebookHue({ id: `theme-${clusterId}` })
}

const MAX_DOTS = 24
const LABEL_ROOM = 48
const GOLDEN = 2.399963

type Placed = { x: number; y: number; r: number }

function truncate(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

let measureCtx: CanvasRenderingContext2D | null = null
function textWidth(text: string, fontSize: number) {
  if (typeof document === 'undefined') return text.length * fontSize * 0.55
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d')
  if (!measureCtx) return text.length * fontSize * 0.55
  const family = getComputedStyle(document.body).fontFamily || 'sans-serif'
  measureCtx.font = `${fontSize}px ${family}`
  return measureCtx.measureText(text).width
}

/** Static force layout of the theme halos, computed once per data set / size. */
function computeLayout(
  clusters: MapCluster[],
  pairs: { a: string; b: string }[],
  width: number,
  height: number,
  labelHalf: (c: MapCluster) => number,
): Map<string, Placed> {
  const out = new Map<string, Placed>()
  if (clusters.length === 0 || width <= 0 || height <= 0) return out
  const max = Math.max(1, ...clusters.map((c) => c.noteIds.length))
  const factor = (c: MapCluster) => 0.38 + 0.62 * Math.sqrt(c.noteIds.length / max)
  const cap = Math.min(92, width / 7)
  let base = cap
  while (base > 20) {
    const area = clusters.reduce(
      (s, c) => s + Math.PI * (base * factor(c) + LABEL_ROOM * 0.6) ** 2,
      0,
    )
    if (area <= 0.62 * width * height) break
    base -= 2
  }

  type N = d3.SimulationNodeDatum & { id: string; r: number }
  const sorted = [...clusters].sort((a, b) => b.noteIds.length - a.noteIds.length)
  const aspect = Math.sqrt(width / height)
  const nodes: N[] = sorted.map((c, i) => {
    const dist = i === 0 ? base * 0.6 : Math.sqrt(i + 0.4) * base * 1.25
    const angle = 3.7 + i * GOLDEN
    return {
      id: c.id,
      r: Math.max(14, base * factor(c)),
      x: width / 2 + Math.cos(angle) * dist * aspect * aspect,
      y: height / 2 + (Math.sin(angle) * dist) / aspect,
    }
  })
  const ids = new Set(nodes.map((n) => n.id))
  const links = pairs
    .filter((p) => ids.has(p.a) && ids.has(p.b))
    .map((p) => ({ source: p.a, target: p.b }))

  const sim = d3
    .forceSimulation<N>(nodes)
    .force(
      'collide',
      d3
        .forceCollide<N>((d) => d.r + LABEL_ROOM)
        .strength(0.95)
        .iterations(3),
    )
    .force('x', d3.forceX<N>(width / 2).strength(0.022 / aspect))
    .force('y', d3.forceY<N>(height / 2).strength(0.09 * aspect))
    .force(
      'link',
      d3
        .forceLink<N, d3.SimulationLinkDatum<N>>(links)
        .id((d) => d.id)
        .distance((l) => (l.source as N).r + (l.target as N).r + 170)
        .strength(0.2),
    )
    .stop()
  // Keep every halo and its label inside the box, so the map opens at scale 1.
  const pad = 12
  const half = new Map(sorted.map((c) => [c.id, labelHalf(c)]))
  for (let i = 0; i < 320; i++) {
    sim.tick()
    for (const n of nodes) {
      const hw = Math.max(n.r, half.get(n.id) ?? 0) + pad
      n.x = Math.min(width - hw, Math.max(hw, n.x ?? width / 2))
      // Bottom: the label under the halo, and room for the zoom controls.
      n.y = Math.min(height - n.r - 46 - pad - 36, Math.max(n.r + pad, n.y ?? height / 2))
    }
  }

  for (const n of nodes) out.set(n.id, { x: n.x ?? width / 2, y: n.y ?? height / 2, r: n.r })
  return out
}

/** Sunflower placement of a theme's dots inside its halo. */
function dotOffsets(count: number, r: number, seed: string) {
  if (count === 1) return [{ x: 0, y: 0 }]
  const spread = r * 0.6
  const start = (hashString(seed) % 628) / 100
  return Array.from({ length: count }, (_, k) => {
    const rho = spread * Math.sqrt((k + 0.5) / count)
    const theta = start + k * GOLDEN
    return { x: Math.cos(theta) * rho, y: Math.sin(theta) * rho }
  })
}

export function NetworkGraph({
  notes,
  clusters,
  bridgeNotes,
  onNoteSelect,
  selectedClusterId = null,
  onClusterSelect,
  labels,
  filterThreshold = 8,
  className,
}: NetworkGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const sceneRef = useRef<SVGGElement>(null)
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null)
  const transformRef = useRef<d3.ZoomTransform>(d3.zoomIdentity)
  const dragRef = useRef<{
    id: string
    pointerId: number
    startX: number
    startY: number
    ox: number
    oy: number
    moved: boolean
    noteId: string | null
  } | null>(null)

  const [size, setSize] = useState({ width: 0, height: 0 })
  const [scale, setScale] = useState(1)
  const [moved, setMoved] = useState<Record<string, { x: number; y: number }>>({})
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [filter, setFilter] = useState('')

  const reduced =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  // ── Size ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const sync = () => {
      const { clientWidth: width, clientHeight: height } = el
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))
    }
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // ── Data ────────────────────────────────────────────────────────────────────
  const noteById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes])
  const clusterIds = useMemo(() => new Set(clusters.map((c) => c.id)), [clusters])
  const bridgeSet = useMemo(() => new Set(bridgeNotes.map((b) => b.noteId)), [bridgeNotes])

  /** Theme pairs joined by at least one bridge note. */
  const pairs = useMemo(() => {
    const seen = new Map<string, { a: string; b: string }>()
    for (const b of bridgeNotes) {
      const ids = (b.clustersConnected ?? []).map(String).filter((id) => clusterIds.has(id))
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const [a, c] = ids[i] < ids[j] ? [ids[i], ids[j]] : [ids[j], ids[i]]
          if (a !== c) seen.set(`${a}|${c}`, { a, b: c })
        }
      }
    }
    return [...seen.values()]
  }, [bridgeNotes, clusterIds])

  /** Half the on-screen width of a theme's name label (it may overflow its halo). */
  const labelHalf = useCallback(
    (c: MapCluster) =>
      (textWidth(truncate(c.name?.trim() || labels.themeFallback(c.clusterId), 28), 15) / 2) *
        1.04 +
      4,
    [labels],
  )

  const layout = useMemo(
    () => computeLayout(clusters, pairs, size.width, size.height, labelHalf),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clusters, pairs, size.width, size.height],
  )

  // A new layout drops manual moves.
  useEffect(() => {
    setMoved({})
  }, [layout])

  const positionOf = useCallback(
    (id: string): Placed | null => {
      const base = layout.get(id)
      if (!base) return null
      const m = moved[id]
      return m ? { ...base, x: m.x, y: m.y } : base
    },
    [layout, moved],
  )

  /** The bridge note in focus: the strongest one of the selected theme, else the strongest overall. */
  const focusBridge = useMemo(() => {
    const ranked = [...bridgeNotes]
      .filter(
        (b) => (b.clustersConnected ?? []).filter((id) => clusterIds.has(String(id))).length >= 2,
      )
      .sort((a, b) => b.bridgeScore - a.bridgeScore)
    const pick =
      (selectedClusterId
        ? ranked.find((b) => (b.clustersConnected ?? []).map(String).includes(selectedClusterId))
        : undefined) ?? ranked[0]
    if (!pick) return null
    const ids = (pick.clustersConnected ?? []).map(String).filter((id) => clusterIds.has(id))
    const a = selectedClusterId && ids.includes(selectedClusterId) ? selectedClusterId : ids[0]
    const b = ids.find((id) => id !== a)
    return b ? { bridge: pick, a, b } : null
  }, [bridgeNotes, clusterIds, selectedClusterId])

  const filterQuery = filter.trim().toLowerCase()
  const nameOf = useCallback(
    (c: MapCluster) => c.name?.trim() || labels.themeFallback(c.clusterId),
    [labels],
  )
  const matches = useCallback(
    (c: MapCluster) => !filterQuery || nameOf(c).toLowerCase().includes(filterQuery),
    [filterQuery, nameOf],
  )

  // ── Zoom & pan ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const svgEl = svgRef.current
    if (!svgEl) return
    const svg = d3.select(svgEl)
    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.25, 4])
      .filter((event) => {
        // Wheel zooms only with Ctrl/⌘ (or a trackpad pinch) so the page keeps scrolling.
        if (event.type === 'wheel') return event.ctrlKey || event.metaKey
        if ((event.target as Element | null)?.closest?.('[data-map-item]')) return false
        return !event.button
      })
      .on('zoom', (event) => {
        transformRef.current = event.transform
        sceneRef.current?.setAttribute('transform', event.transform.toString())
        const k = Math.round(event.transform.k * 100) / 100
        setScale((prev) => (prev === k ? prev : k))
      })
    zoomRef.current = zoom
    svg.call(zoom).on('dblclick.zoom', null)
    return () => {
      svg.on('.zoom', null)
    }
  }, [])

  const fitTransform = useCallback(() => {
    if (layout.size === 0 || !size.width || !size.height) return d3.zoomIdentity
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity
    for (const c of clusters) {
      const p = positionOf(c.id)
      if (!p) continue
      const half = Math.max(p.r, labelHalf(c))
      x0 = Math.min(x0, p.x - half)
      x1 = Math.max(x1, p.x + half)
      y0 = Math.min(y0, p.y - p.r)
      y1 = Math.max(y1, p.y + p.r + 48 + 36) // label + zoom controls
    }
    const pad = 16
    const k = Math.min(1, (size.width - pad * 2) / (x1 - x0), (size.height - pad * 2) / (y1 - y0))
    const cx = (x0 + x1) / 2
    const cy = (y0 + y1) / 2
    return d3.zoomIdentity
      .translate(size.width / 2, size.height / 2)
      .scale(k)
      .translate(-cx, -cy)
  }, [clusters, layout, positionOf, size, labelHalf])

  const applyTransform = useCallback(
    (t: d3.ZoomTransform, animate: boolean) => {
      const svgEl = svgRef.current
      const zoom = zoomRef.current
      if (!svgEl || !zoom) return
      const sel = d3.select(svgEl)
      if (animate && !reduced)
        sel.transition().duration(450).ease(d3.easeCubicOut).call(zoom.transform, t)
      else sel.call(zoom.transform, t)
    },
    [reduced],
  )

  // Fit the whole map whenever the layout changes (first paint, resize, new data).
  useEffect(() => {
    if (layout.size === 0) return
    applyTransform(fitTransform(), false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout])

  // Bring the selected theme into view when it is off screen.
  useEffect(() => {
    if (!selectedClusterId) return
    const p = positionOf(selectedClusterId)
    const zoom = zoomRef.current
    const svgEl = svgRef.current
    if (!p || !zoom || !svgEl) return
    const t = transformRef.current
    const [sx, sy] = t.apply([p.x, p.y])
    const rr = p.r * t.k
    const inside =
      sx - rr >= 0 && sx + rr <= size.width && sy - rr >= 0 && sy + rr + 40 <= size.height
    if (inside) return
    const target = d3.zoomIdentity
      .translate(size.width / 2, size.height / 2)
      .scale(t.k)
      .translate(-p.x, -p.y)
    applyTransform(target, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClusterId])

  const zoomBy = (factor: number) => {
    const svgEl = svgRef.current
    const zoom = zoomRef.current
    if (!svgEl || !zoom) return
    const sel = d3.select(svgEl)
    if (reduced) sel.call(zoom.scaleBy, factor)
    else sel.transition().duration(220).call(zoom.scaleBy, factor)
  }

  // ── Theme drag / click ──────────────────────────────────────────────────────
  const onPointerDown = (e: ReactPointerEvent<SVGGElement>, id: string) => {
    if (e.button !== 0) return
    const p = positionOf(id)
    if (!p) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const dot = (e.target as Element).closest('[data-note-id]')
    dragRef.current = {
      id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      ox: p.x,
      oy: p.y,
      moved: false,
      noteId: dot?.getAttribute('data-note-id') ?? null,
    }
  }
  const onPointerMove = (e: ReactPointerEvent<SVGGElement>) => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    d.moved = true
    const k = transformRef.current.k
    setMoved((prev) => ({ ...prev, [d.id]: { x: d.ox + dx / k, y: d.oy + dy / k } }))
  }
  const onPointerUp = (e: ReactPointerEvent<SVGGElement>) => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    dragRef.current = null
    if (d.moved) return
    if (d.noteId) onNoteSelect(d.noteId)
    else onClusterSelect?.(d.id)
  }
  const onThemeKey = (e: ReactKeyboardEvent<SVGGElement>, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onClusterSelect?.(id)
    }
  }
  const resetTheme = (id: string) =>
    setMoved((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })

  // ── Render helpers ──────────────────────────────────────────────────────────
  // Text keeps ≥ 12 px on screen when the map is zoomed out.
  const fs = (base: number, min = 12) => Math.max(base, min / Math.min(scale, 1))

  const bridgeTitle = focusBridge
    ? `${truncate(focusBridge.bridge.note?.title?.trim() || noteById.get(focusBridge.bridge.noteId)?.title?.trim() || labels.untitled, 24)} · ${labels.percent(focusBridge.bridge.bridgeScore)}`
    : ''
  const bridgeFs = fs(12)
  const bridgeW = bridgeTitle ? textWidth(bridgeTitle, bridgeFs) + bridgeFs * 2.2 : 0
  const bridgeH = bridgeFs * 2.5

  const focusCurve = (() => {
    if (!focusBridge) return null
    const pa = positionOf(focusBridge.a)
    const pb = positionOf(focusBridge.b)
    if (!pa || !pb) return null
    const mx = (pa.x + pb.x) / 2
    const my = (pa.y + pb.y) / 2
    const dx = pb.x - pa.x
    const dy = pb.y - pa.y
    const len = Math.hypot(dx, dy) || 1
    const bend = len * 0.2
    // Obstacles for the label: every theme name block (strong) and halo (weak).
    type Box = { x0: number; y0: number; x1: number; y1: number; w: number }
    const boxes: Box[] = []
    const k = Math.min(scale, 1)
    for (const c of clusters) {
      const q = positionOf(c.id)
      if (!q) continue
      const hw = (labelHalf(c) * fs(15, 14)) / 15
      boxes.push({
        x0: q.x - hw,
        x1: q.x + hw,
        y0: q.y + q.r + 4,
        y1: q.y + q.r + 8 + fs(15, 14) + fs(12) * 1.6,
        w: 1,
      })
      boxes.push({
        x0: q.x - q.r * 0.75,
        x1: q.x + q.r * 0.75,
        y0: q.y - q.r * 0.75,
        y1: q.y + q.r * 0.75,
        w: 0.35,
      })
    }
    const overlap = (lx: number, ly: number) => {
      const r = {
        x0: lx - bridgeW / 2,
        x1: lx + bridgeW / 2,
        y0: ly - bridgeH / 2,
        y1: ly + bridgeH / 2,
      }
      return (
        boxes.reduce((sum, b) => {
          const ox = Math.min(r.x1, b.x1) - Math.max(r.x0, b.x0)
          const oy = Math.min(r.y1, b.y1) - Math.max(r.y0, b.y0)
          return ox > 0 && oy > 0 ? sum + ox * oy * b.w : sum
        }, 0) / k
      )
    }
    let best: { cx: number; cy: number; lx: number; ly: number; score: number } | null = null
    for (const sign of [1, -1]) {
      const nx = (-dy / len) * sign
      const ny = (dx / len) * sign
      const cx = mx + nx * bend
      const cy = my + ny * bend
      for (const t of [0.5, 0.42, 0.58, 0.34, 0.66]) {
        const u = 1 - t
        const lx = u * u * pa.x + 2 * u * t * cx + t * t * pb.x
        const ly = u * u * pa.y + 2 * u * t * cy + t * t * pb.y
        // Small preferences: centred label, curve bowing upwards.
        const score = overlap(lx, ly) + Math.abs(t - 0.5) * 400 + (cy > my ? 150 : 0)
        if (!best || score < best.score) best = { cx, cy, lx, ly, score }
      }
    }
    const { cx, cy, lx, ly } = best!
    return {
      d: `M ${pa.x} ${pa.y} Q ${cx} ${cy} ${pb.x} ${pb.y}`,
      lx,
      ly,
      key: `${focusBridge.a}|${focusBridge.b}`,
    }
  })()

  const showFilter = clusters.length > filterThreshold

  return (
    <div
      ref={containerRef}
      className={cn('relative h-full w-full overflow-hidden', className)}
      role="group"
      aria-label={labels.mapLabel}
      aria-describedby="theme-map-hint"
    >
      <p id="theme-map-hint" className="sr-only">
        {labels.hint}
      </p>
      <svg
        ref={svgRef}
        direction="ltr"
        className="block h-full w-full cursor-grab select-none active:cursor-grabbing"
      >
        <g ref={sceneRef}>
          {/* Thin links between themes that share a bridge note */}
          <g
            fill="none"
            className="stroke-faint-foreground/55"
            strokeWidth={1.2 / Math.min(scale, 1)}
          >
            {pairs.map((p) => {
              if (
                focusCurve &&
                `${p.a}|${p.b}` === [focusBridge!.a, focusBridge!.b].sort().join('|')
              )
                return null
              const a = positionOf(p.a)
              const b = positionOf(p.b)
              if (!a || !b) return null
              return <line key={`${p.a}|${p.b}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
            })}
          </g>
          {focusCurve && (
            <path
              d={focusCurve.d}
              fill="none"
              className="stroke-ai"
              strokeWidth={2.2 / Math.min(scale, 1)}
              strokeDasharray="7 7"
              strokeLinecap="round"
            />
          )}

          {/* Themes */}
          {clusters.map((c) => {
            const p = positionOf(c.id)
            if (!p) return null
            const hue = themeHue(c.clusterId)
            const selected = selectedClusterId === c.id
            const name = nameOf(c)
            const dim = !matches(c)
            const members = c.noteIds
              .map((id) => noteById.get(id))
              .filter((n): n is MapNote => !!n)
              .sort((a, b) => Number(!!b.isCentral) - Number(!!a.isCentral))
              .slice(0, MAX_DOTS)
            const offsets = dotOffsets(members.length, p.r, c.id)
            const dotR = Math.min(8.5, Math.max(3.5, p.r / 11))
            const nameSize = fs(15, 14)
            const countSize = fs(12)
            const nameY = p.r + 6 + nameSize
            const countY = nameY + countSize * 1.45
            return (
              <g
                key={c.id}
                data-map-item
                role="button"
                tabIndex={0}
                aria-pressed={selected}
                aria-label={`${name} · ${labels.noteCount(c.noteIds.length)}`}
                transform={`translate(${p.x},${p.y})`}
                className={cn(
                  'group/theme cursor-pointer outline-none transition-opacity duration-150 motion-reduce:transition-none',
                  dim && 'opacity-25',
                )}
                style={{ ['--h' as string]: hue.solid, ['--hm' as string]: hue.mid }}
                onPointerDown={(e) => onPointerDown(e, c.id)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={() => {
                  dragRef.current = null
                }}
                onDoubleClick={() => resetTheme(c.id)}
                onKeyDown={(e) => onThemeKey(e, c.id)}
                onFocus={(e) => {
                  if (e.currentTarget.matches(':focus-visible')) setFocusedId(c.id)
                }}
                onBlur={() => setFocusedId((prev) => (prev === c.id ? null : prev))}
              >
                <title>{`${name} · ${labels.noteCount(c.noteIds.length)}`}</title>
                <circle
                  r={p.r}
                  className={cn(
                    'fill-[color:var(--h)] transition-opacity duration-150 motion-reduce:transition-none',
                    selected
                      ? 'opacity-[0.16] dark:opacity-[0.26]'
                      : 'opacity-[0.12] group-hover/theme:opacity-[0.18] dark:opacity-[0.2] dark:group-hover/theme:opacity-[0.28]',
                  )}
                />
                {selected && (
                  <circle
                    r={p.r}
                    fill="none"
                    className="stroke-[color:var(--h)] dark:stroke-[color:var(--hm)]"
                    strokeWidth={2 / Math.min(scale, 1)}
                  />
                )}
                {focusedId === c.id && (
                  <circle
                    r={p.r + 5}
                    fill="none"
                    className="stroke-ring"
                    strokeWidth={2 / Math.min(scale, 1)}
                  />
                )}
                {members.map((n, i) => {
                  const o = offsets[i]
                  const isBridge = bridgeSet.has(n.id)
                  const vary = 0.72 + ((hashString(n.id) % 100) / 100) * 0.38
                  const r = n.isCentral ? dotR * 1.2 : dotR * vary
                  return (
                    <circle
                      key={n.id}
                      data-note-id={n.id}
                      cx={o.x}
                      cy={o.y}
                      r={r}
                      className={cn(
                        'fill-[color:var(--h)] transition-opacity duration-150 hover:opacity-75 motion-reduce:transition-none',
                        isBridge && 'stroke-ai',
                      )}
                      strokeWidth={isBridge ? 2 : 0}
                    >
                      <title>{n.title?.trim() || labels.untitled}</title>
                    </circle>
                  )
                })}
                <text
                  y={nameY}
                  textAnchor="middle"
                  fontSize={nameSize}
                  fontWeight={selected ? 600 : 500}
                  className="fill-foreground font-sans"
                  style={{
                    paintOrder: 'stroke',
                    stroke: 'var(--surface-subtle)',
                    strokeWidth: 4,
                    strokeLinejoin: 'round',
                  }}
                >
                  {truncate(name, 28)}
                </text>
                <text
                  y={countY}
                  textAnchor="middle"
                  fontSize={countSize}
                  className="fill-muted-foreground font-mono"
                  style={{
                    paintOrder: 'stroke',
                    stroke: 'var(--surface-subtle)',
                    strokeWidth: 4,
                    strokeLinejoin: 'round',
                  }}
                >
                  {labels.noteCount(c.noteIds.length)}
                </text>
              </g>
            )
          })}

          {/* Label of the bridge note in focus */}
          {focusCurve && focusBridge && (
            <g
              data-map-item
              role="button"
              tabIndex={0}
              aria-label={bridgeTitle}
              transform={`translate(${focusCurve.lx},${focusCurve.ly})`}
              className="group/bridge cursor-pointer outline-none"
              onClick={() => onNoteSelect(focusBridge.bridge.noteId)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onNoteSelect(focusBridge.bridge.noteId)
                }
              }}
            >
              <rect
                x={-bridgeW / 2}
                y={-bridgeH / 2}
                width={bridgeW}
                height={bridgeH}
                rx={bridgeH / 2}
                className="fill-card stroke-ai/35 transition-colors duration-150 group-hover/bridge:stroke-ai group-focus-visible/bridge:stroke-ring motion-reduce:transition-none"
                strokeWidth={1 / Math.min(scale, 1)}
              />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={bridgeFs}
                className="fill-ai font-sans"
              >
                {bridgeTitle}
              </text>
            </g>
          )}
        </g>
      </svg>

      {showFilter && (
        <div className="absolute start-3 top-3 z-10 w-[min(240px,calc(100%-1.5rem))]">
          <Search
            size={14}
            className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-faint-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={labels.filterPlaceholder}
            aria-label={labels.filterPlaceholder}
            className="h-8 w-full rounded-full border border-border bg-card ps-8 pe-3 text-[13px] text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      )}

      <div className="absolute bottom-3 end-3 z-10 flex items-center gap-0.5 rounded-full border border-border bg-card/90 p-0.5 backdrop-blur-sm">
        {[
          { label: labels.zoomOut, icon: <Minus size={14} />, run: () => zoomBy(1 / 1.3) },
          { label: labels.zoomIn, icon: <Plus size={14} />, run: () => zoomBy(1.3) },
          {
            label: labels.fitView,
            icon: <Maximize2 size={14} />,
            run: () => applyTransform(fitTransform(), true),
          },
        ].map((b) => (
          <button
            key={b.label}
            type="button"
            onClick={b.run}
            aria-label={b.label}
            title={b.label}
            className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
          >
            {b.icon}
          </button>
        ))}
      </div>
    </div>
  )
}
