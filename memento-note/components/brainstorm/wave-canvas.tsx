'use client'

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { forceCollide, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3'
import { Check, Maximize2, Minus, Plus, Sparkles, Star, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import type { PresenceUser } from '@/hooks/use-brainstorm-socket'
import { LiveCursors } from '@/components/brainstorm/live-cursors'
import { branchHue, branchLabel, isProposal } from '@/components/brainstorm/branch-colors'
import { textDirection } from '@/lib/i18n/languages'

/** Minimal idea shape: live ideas and playback snapshots both fit it. */
export interface CanvasIdea {
  id: string
  title: string
  waveNumber: number
  parentIdeaId: string | null
  positionX: number | null
  positionY: number | null
  status: string
  isStarred?: boolean
  createdByType?: string | null
  creator?: { name: string | null } | null
}

interface WaveCanvasProps {
  seedIdea: string
  sourceNoteTitle?: string | null
  ideas: CanvasIdea[]
  selectedNodeId: string | null
  onNodeSelect: (id: string | null) => void
  /** Stored units (the server's coordinate space). */
  onPositionUpdate?: (id: string, pos: { x: number; y: number }) => void
  onCreateIdea?: (data: { title: string; parentIdeaId?: string }) => void
  onKeep?: (id: string) => void
  onDiscard?: (id: string) => void
  remoteMove?: { ideaId: string; x: number; y: number; _seq: number } | null
  /** Increment to focus the "new idea" card. */
  composeTrigger?: number
  fitTrigger?: number
  canEdit: boolean
  /** Playback: snapshot on screen, nothing can change. */
  readOnly?: boolean
  others: PresenceUser[]
  moveCursor: (cursor: { x: number; y: number } | null) => void
  /** Bottom-centre slot of the canvas (playback bar). */
  overlay?: React.ReactNode
}

/** Stored positions come from the server's radial layout (small radii): spread them for cards. */
const STORED_TO_DISPLAY = 1
const CARD_W = 240
const CARD_H = 150
const ROOT_W = 280
const ROOT_H = 150
const COMPOSER_W = 240
const COMPOSER_H = 96
const PAD = 160
const ROOT_ID = '__root__'
const MIN_SCALE = 0.5
const MAX_SCALE = 1.25

type Point = { x: number; y: number }
type LayoutNode = SimulationNodeDatum & { id: string; tx: number; ty: number; r: number }

/**
 * Card-aware layout: start from the stored positions, then push overlapping cards apart.
 * Collision runs in a space where y is doubled, so a circle covers a wide, short card.
 * Deterministic (d3-force's random source is seeded): every participant sees the same canvas.
 */
function computeLayout(ideas: CanvasIdea[]): Map<string, Point> {
  const nodes: LayoutNode[] = [{ id: ROOT_ID, x: 0, y: 0, fx: 0, fy: 0, tx: 0, ty: 0, r: 165 }]
  ideas.forEach((idea, idx) => {
    let x: number
    let y: number
    if (
      idea.positionX != null &&
      idea.positionY != null &&
      Number.isFinite(idea.positionX) &&
      Number.isFinite(idea.positionY)
    ) {
      x = idea.positionX * STORED_TO_DISPLAY
      y = idea.positionY * STORED_TO_DISPLAY
    } else {
      const wave = idea.waveNumber || 1
      const angle = (idx % 3) * ((2 * Math.PI) / 3) + (wave - 1) * 0.5
      const radius = wave * 150 * STORED_TO_DISPLAY
      x = Math.cos(angle) * radius
      y = Math.sin(angle) * radius
    }
    nodes.push({ id: idea.id, x, y: y * 2, tx: x, ty: y * 2, r: 160 })
  })
  const sim = forceSimulation<LayoutNode>(nodes)
    .force(
      'collide',
      forceCollide<LayoutNode>((d) => d.r)
        .strength(1)
        .iterations(3),
    )
    .force('x', forceX<LayoutNode>((d) => d.tx).strength(0.06))
    .force('y', forceY<LayoutNode>((d) => d.ty).strength(0.06))
    .stop()
  for (let i = 0; i < 300; i++) sim.tick()
  return new Map(nodes.map((n) => [n.id, { x: n.x ?? 0, y: (n.y ?? 0) / 2 }]))
}

type Box = { x: number; y: number; w: number; h: number }

/** Nearest free spot to `target` for a box of size w×h (does not disturb the cards). */
function findFreeSpot(target: Point, w: number, h: number, boxes: Box[]): Point {
  const free = (p: Point) =>
    boxes.every(
      (b) => Math.abs(p.x - b.x) >= (w + b.w) / 2 + 20 || Math.abs(p.y - b.y) >= (h + b.h) / 2 + 16,
    )
  if (free(target)) return target
  const step = 40
  for (let ring = 1; ring <= 30; ring++) {
    const candidates: Point[] = []
    for (let i = -ring; i <= ring; i++) {
      candidates.push({ x: target.x + i * step, y: target.y - ring * step })
      candidates.push({ x: target.x + i * step, y: target.y + ring * step })
      if (i !== -ring && i !== ring) {
        candidates.push({ x: target.x - ring * step, y: target.y + i * step })
        candidates.push({ x: target.x + ring * step, y: target.y + i * step })
      }
    }
    candidates.sort(
      (a, b) =>
        Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y),
    )
    const hit = candidates.find(free)
    if (hit) return hit
  }
  return target
}

function curve(a: Point, b: Point): string {
  const dx = b.x - a.x
  const dy = b.y - a.y
  if (Math.abs(dx) >= Math.abs(dy)) {
    return `M${a.x} ${a.y} C ${a.x + dx * 0.5} ${a.y}, ${a.x + dx * 0.5} ${b.y}, ${b.x} ${b.y}`
  }
  return `M${a.x} ${a.y} C ${a.x} ${a.y + dy * 0.5}, ${b.x} ${a.y + dy * 0.5}, ${b.x} ${b.y}`
}

export const WaveCanvas: React.FC<WaveCanvasProps> = ({
  seedIdea,
  sourceNoteTitle,
  ideas,
  selectedNodeId,
  onNodeSelect,
  onPositionUpdate,
  onCreateIdea,
  onKeep,
  onDiscard,
  remoteMove,
  composeTrigger,
  fitTrigger,
  canEdit,
  readOnly = false,
  others,
  moveCursor,
  overlay,
}) => {
  const { t, language } = useLanguage()
  const isRtl = textDirection(language) === 'rtl'
  const textDir = isRtl ? 'rtl' : 'ltr'
  const scrollerRef = useRef<HTMLDivElement>(null)
  const sizerRef = useRef<HTMLDivElement>(null)
  const composerInputRef = useRef<HTMLInputElement>(null)
  const [viewport, setViewport] = useState({ w: 0, h: 0 })
  const [scale, setScale] = useState(1)
  const [overrides, setOverrides] = useState<Record<string, Point>>({})
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const [composerText, setComposerText] = useState('')
  const dragStart = useRef<{
    id: string
    cx: number
    cy: number
    ox: number
    oy: number
    moved: boolean
  } | null>(null)
  const panStart = useRef<{ cx: number; cy: number; sl: number; st: number } | null>(null)
  const justDragged = useRef(false)
  const pendingCenter = useRef<Point | null>(null)
  const lastOffset = useRef<Point | null>(null)
  const editable = canEdit && !readOnly

  // Positions moved here or by another participant win over the fetched ones until the next fetch agrees.
  useEffect(() => {
    if (!remoteMove) return
    setOverrides((prev) => ({ ...prev, [remoteMove.ideaId]: { x: remoteMove.x, y: remoteMove.y } }))
  }, [remoteMove])

  const placed = useMemo(
    () =>
      ideas.map((i) => {
        const o = overrides[i.id]
        return o ? { ...i, positionX: o.x, positionY: o.y } : i
      }),
    [ideas, overrides],
  )
  const layoutKey = placed.map((i) => `${i.id}:${i.positionX}:${i.positionY}`).join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(() => computeLayout(placed), [layoutKey])

  const posOf = useCallback(
    (id: string): Point =>
      drag && drag.id === id ? { x: drag.x, y: drag.y } : (layout.get(id) ?? { x: 0, y: 0 }),
    [drag, layout],
  )

  const byId = useMemo(() => new Map(ideas.map((i) => [i.id, i])), [ideas])
  const replyTo = selectedNodeId ? (byId.get(selectedNodeId) ?? null) : null

  const boxes: Box[] = useMemo(() => {
    const list: Box[] = [{ x: 0, y: 0, w: ROOT_W, h: ROOT_H }]
    for (const i of ideas) {
      const p = layout.get(i.id)
      if (p) list.push({ x: p.x, y: p.y, w: CARD_W, h: CARD_H })
    }
    return list
  }, [ideas, layout])

  const composerPos = useMemo(() => {
    if (!editable) return null
    const anchor = replyTo ? layout.get(replyTo.id) : null
    const target = anchor ? { x: anchor.x, y: anchor.y + 175 } : { x: 330, y: 250 }
    return findFreeSpot(target, COMPOSER_W, COMPOSER_H, boxes)
  }, [editable, replyTo, layout, boxes])

  // World bounds (root-centred coordinates) → offset into the scrollable world.
  const bounds = useMemo(() => {
    const all = composerPos ? [...boxes, { ...composerPos, w: COMPOSER_W, h: COMPOSER_H }] : boxes
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity
    for (const b of all) {
      minX = Math.min(minX, b.x - b.w / 2)
      maxX = Math.max(maxX, b.x + b.w / 2)
      minY = Math.min(minY, b.y - b.h / 2)
      maxY = Math.max(maxY, b.y + b.h / 2)
    }
    return { minX, minY, w: maxX - minX, h: maxY - minY }
  }, [boxes, composerPos])

  const worldW = Math.max(bounds.w + PAD * 2, viewport.w / scale)
  const worldH = Math.max(bounds.h + PAD * 2, viewport.h / scale)
  const offX = (worldW - bounds.w) / 2 - bounds.minX
  const offY = (worldH - bounds.h) / 2 - bounds.minY

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const measure = () => setViewport({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Keep the canvas still when the world grows (a new idea at the edge shifts the offset).
  useLayoutEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const prev = lastOffset.current
    lastOffset.current = { x: offX, y: offY }
    if (pendingCenter.current) {
      const c = pendingCenter.current
      pendingCenter.current = null
      el.scrollLeft = (c.x + offX) * scale - el.clientWidth / 2
      el.scrollTop = (c.y + offY) * scale - el.clientHeight / 2
      return
    }
    if (prev && (prev.x !== offX || prev.y !== offY)) {
      el.scrollLeft += (offX - prev.x) * scale
      el.scrollTop += (offY - prev.y) * scale
    }
  }, [offX, offY, scale])

  // Open on the seed card once the viewport is known.
  const centeredOnce = useRef(false)
  useLayoutEffect(() => {
    if (centeredOnce.current || viewport.w === 0) return
    centeredOnce.current = true
    const el = scrollerRef.current
    if (!el) return
    el.scrollLeft = offX * scale - el.clientWidth / 2
    el.scrollTop = offY * scale - el.clientHeight / 2
  }, [viewport.w, offX, offY, scale])

  const viewCenter = (): Point => {
    const el = scrollerRef.current
    if (!el) return { x: 0, y: 0 }
    return {
      x: (el.scrollLeft + el.clientWidth / 2) / scale - offX,
      y: (el.scrollTop + el.clientHeight / 2) / scale - offY,
    }
  }

  const zoomTo = (next: number, center?: Point) => {
    const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(next * 100) / 100))
    pendingCenter.current = center ?? viewCenter()
    setScale(s)
    if (s === scale) {
      // No re-render from setScale: apply now.
      const el = scrollerRef.current
      const c = pendingCenter.current
      pendingCenter.current = null
      if (el && c) {
        el.scrollTo({
          left: (c.x + offX) * s - el.clientWidth / 2,
          top: (c.y + offY) * s - el.clientHeight / 2,
          behavior: 'smooth',
        })
      }
    }
  }

  const fit = () => {
    const el = scrollerRef.current
    if (!el) return
    const s = Math.min(1, el.clientWidth / (bounds.w + 80), el.clientHeight / (bounds.h + 80))
    zoomTo(s, { x: bounds.minX + bounds.w / 2, y: bounds.minY + bounds.h / 2 })
  }

  useEffect(() => {
    if (fitTrigger) fit()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitTrigger])

  const focusComposer = () => {
    const input = composerInputRef.current
    if (!input) return
    input.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' })
    input.focus({ preventScroll: true })
  }

  useEffect(() => {
    if (composeTrigger) focusComposer()
  }, [composeTrigger])

  // ── Pointer: drag cards (mouse / pen), pan the background, share the cursor ──
  const toWorld = (clientX: number, clientY: number): Point => {
    const rect = sizerRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return { x: (clientX - rect.left) / scale - offX, y: (clientY - rect.top) / scale - offY }
  }

  const onCardPointerDown = (e: React.PointerEvent<HTMLDivElement>, id: string) => {
    if (!editable || e.button !== 0 || e.pointerType === 'touch') return
    if ((e.target as HTMLElement).closest('[data-no-drag]')) return
    const p = layout.get(id)
    if (!p) return
    dragStart.current = { id, cx: e.clientX, cy: e.clientY, ox: p.x, oy: p.y, moved: false }
  }

  const onCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = dragStart.current
    if (!s) return
    const dx = (e.clientX - s.cx) / scale
    const dy = (e.clientY - s.cy) / scale
    if (!s.moved && Math.hypot(dx, dy) < 4) return
    if (!s.moved) e.currentTarget.setPointerCapture(e.pointerId)
    s.moved = true
    setDrag({ id: s.id, x: s.ox + dx, y: s.oy + dy })
  }

  const onCardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = dragStart.current
    dragStart.current = null
    if (!s) return
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId)
    if (!s.moved) return
    const x = s.ox + (e.clientX - s.cx) / scale
    const y = s.oy + (e.clientY - s.cy) / scale
    const stored = { x: x / STORED_TO_DISPLAY, y: y / STORED_TO_DISPLAY }
    setOverrides((prev) => ({ ...prev, [s.id]: stored }))
    setDrag(null)
    justDragged.current = true
    setTimeout(() => {
      justDragged.current = false
    }, 0)
    onPositionUpdate?.(s.id, stored)
  }

  const isBackground = (target: EventTarget) => {
    const el = target as HTMLElement
    return (
      el === sizerRef.current ||
      el.dataset?.canvasBg === 'true' ||
      el.tagName === 'svg' ||
      el.tagName === 'path'
    )
  }

  const onBgPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.pointerType === 'touch' || !isBackground(e.target)) return
    const el = scrollerRef.current
    if (!el) return
    panStart.current = { cx: e.clientX, cy: e.clientY, sl: el.scrollLeft, st: el.scrollTop }
  }

  const onBgPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') moveCursor(toWorld(e.clientX, e.clientY))
    const p = panStart.current
    const el = scrollerRef.current
    if (!p || !el) return
    el.scrollLeft = p.sl - (e.clientX - p.cx)
    el.scrollTop = p.st - (e.clientY - p.cy)
  }

  const endPan = () => {
    panStart.current = null
  }

  const submitIdea = (e: React.FormEvent) => {
    e.preventDefault()
    const title = composerText.trim()
    if (!title || !onCreateIdea) return
    onCreateIdea({ title, parentIdeaId: replyTo?.id })
    setComposerText('')
  }

  // ── Links ──
  const links = ideas.map((idea) => {
    const parent = idea.parentIdeaId && byId.has(idea.parentIdeaId) ? idea.parentIdeaId : ROOT_ID
    const a = parent === ROOT_ID ? { x: 0, y: 0 } : posOf(parent)
    const b = posOf(idea.id)
    return {
      id: idea.id,
      d: curve({ x: a.x + offX, y: a.y + offY }, { x: b.x + offX, y: b.y + offY }),
      color: branchHue(idea.waveNumber).solid,
      dashed: isProposal(idea),
    }
  })
  const composerLink = composerPos
    ? (() => {
        const a = replyTo ? posOf(replyTo.id) : { x: 0, y: 0 }
        return curve(
          { x: a.x + offX, y: a.y + offY },
          { x: composerPos.x + offX, y: composerPos.y + offY },
        )
      })()
    : null

  const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)

  return (
    <div className="relative h-full w-full">
      <div
        ref={scrollerRef}
        dir="ltr"
        className={cn(
          'h-full w-full cursor-grab overflow-auto bg-surface-subtle bg-[radial-gradient(var(--border)_1px,transparent_1.2px)] [background-size:22px_22px] [scrollbar-width:thin] active:cursor-grabbing',
        )}
        style={{ backgroundAttachment: 'local' }}
        onPointerDown={onBgPointerDown}
        onPointerMove={onBgPointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        onPointerLeave={() => {
          endPan()
          moveCursor(null)
        }}
        onDoubleClick={(e) => {
          if (!editable || !isBackground(e.target)) return
          onNodeSelect(null)
          composerInputRef.current?.focus({ preventScroll: true })
        }}
      >
        <div
          ref={sizerRef}
          data-canvas-bg="true"
          className="relative"
          style={{ width: worldW * scale, height: worldH * scale }}
        >
          <div
            data-canvas-bg="true"
            className="absolute top-0 origin-top-left"
            style={{ width: worldW, height: worldH, transform: `scale(${scale})`, left: 0 }}
          >
            <svg
              aria-hidden
              className="pointer-events-none absolute inset-0"
              width={worldW}
              height={worldH}
            >
              <g fill="none" strokeWidth={1.6} strokeLinecap="round">
                {links.map((l) => (
                  <path
                    key={l.id}
                    d={l.d}
                    stroke={l.color}
                    strokeDasharray={l.dashed ? '5 6' : undefined}
                    className="opacity-60 dark:opacity-80"
                  />
                ))}
                {composerLink && (
                  <path
                    d={composerLink}
                    strokeDasharray="5 6"
                    className="stroke-foreground opacity-20"
                  />
                )}
              </g>
            </svg>

            {/* Seed */}
            <div
              data-id="root"
              dir={textDir}
              className="absolute w-[280px] rounded-[18px] bg-foreground px-5 py-4 text-background shadow-warm"
              style={{ left: offX, top: offY, transform: 'translate(-50%, -50%)' }}
            >
              <span className="text-xs text-background/75">
                {t('appViews.brainstorm.startingQuestion')}
              </span>
              <p
                dir="auto"
                className="mt-1 line-clamp-4 text-balance font-serif text-[21px] leading-[1.3]"
              >
                {seedIdea}
              </p>
              {sourceNoteTitle ? (
                <p className="mt-2 truncate text-xs text-background/75">
                  {t('appViews.brainstorm.fromNote', { title: sourceNoteTitle })}
                </p>
              ) : null}
            </div>

            {/* Ideas */}
            {ideas.map((idea) => {
              const p = posOf(idea.id)
              const hue = branchHue(idea.waveNumber)
              const proposal = isProposal(idea)
              const selected = selectedNodeId === idea.id
              const dragging = drag?.id === idea.id
              const author =
                idea.creator?.name ||
                (idea.createdByType === 'ai' || !idea.createdByType ? t('brainstorm.aiIdea') : '')
              const branch = branchLabel(idea.waveNumber, t)
              return (
                <div
                  key={idea.id}
                  data-id={idea.id}
                  dir={textDir}
                  className={cn(
                    'group absolute w-[240px] rounded-[14px] px-4 py-3.5 transition-shadow duration-150 ease-out motion-reduce:transition-none',
                    proposal
                      ? 'border border-dashed border-ai/45 bg-ai-soft'
                      : 'border border-border bg-card',
                    !proposal && (idea.isStarred || selected) && 'shadow-warm',
                    'hover:shadow-warm has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-ring',
                    editable && 'cursor-grab',
                    dragging && 'z-20 cursor-grabbing shadow-warm',
                    selected && 'z-10',
                  )}
                  style={{
                    left: p.x + offX,
                    top: p.y + offY,
                    transform: 'translate(-50%, -50%)',
                    outline: selected ? `2px solid ${hue.solid}` : undefined,
                    outlineOffset: -1,
                    touchAction: 'pan-x pan-y',
                  }}
                  onPointerDown={(e) => onCardPointerDown(e, idea.id)}
                  onPointerMove={onCardPointerMove}
                  onPointerUp={onCardPointerUp}
                  onPointerCancel={() => {
                    dragStart.current = null
                    setDrag(null)
                  }}
                >
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      if (justDragged.current) return
                      onNodeSelect(selected ? null : idea.id)
                    }}
                    onDoubleClick={(e) => {
                      if (!editable) return
                      e.stopPropagation()
                      onNodeSelect(idea.id)
                      setTimeout(() => composerInputRef.current?.focus({ preventScroll: true }), 0)
                    }}
                    className="block w-full cursor-[inherit] text-start focus-visible:outline-none"
                  >
                    <span
                      className={cn(
                        'flex min-w-0 items-center gap-1.5 text-xs',
                        proposal ? 'text-ai' : 'text-muted-foreground',
                      )}
                    >
                      {proposal ? (
                        <Sparkles className="size-3 shrink-0" aria-hidden />
                      ) : (
                        <span
                          aria-hidden
                          className="size-2 shrink-0 rounded-[3px]"
                          style={{ background: hue.solid }}
                        />
                      )}
                      <span className="truncate">
                        {proposal
                          ? `${t('appViews.brainstorm.aiProposed')} · ${branch}`
                          : author
                            ? `${branch} · ${author}`
                            : branch}
                      </span>
                    </span>
                    <span
                      dir="auto"
                      className="mt-1.5 line-clamp-3 block font-serif text-[17px] leading-[1.35] text-foreground"
                    >
                      {idea.title}
                    </span>
                    {(idea.isStarred || idea.status === 'converted') && (
                      <span className="mt-2 flex items-center gap-3 font-mono text-xs">
                        {idea.isStarred && (
                          <span className="inline-flex items-center gap-1 text-warning">
                            <Star className="size-3 fill-current" aria-hidden />
                            <span className="sr-only">{t('appViews.brainstorm.starred')}</span>
                          </span>
                        )}
                        {idea.status === 'converted' && (
                          <span className="inline-flex items-center gap-1 text-success">
                            <Check className="size-3" aria-hidden />
                            {t('brainstorm.noteCreated')}
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                  {proposal && editable && (onKeep || onDiscard) && (
                    <span data-no-drag className="mt-2.5 flex gap-1.5">
                      {onKeep && (
                        <Button
                          type="button"
                          variant="ink"
                          size="xs"
                          className="h-7 rounded-full px-2.5"
                          onClick={() => onKeep(idea.id)}
                        >
                          {t('appViews.brainstorm.keep')}
                        </Button>
                      )}
                      {onDiscard && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className="h-7 rounded-full px-2.5 text-ai hover:bg-background/60 hover:text-ai"
                          onClick={() => onDiscard(idea.id)}
                        >
                          {t('appViews.brainstorm.discard')}
                        </Button>
                      )}
                    </span>
                  )}
                </div>
              )
            })}

            {/* New idea */}
            {composerPos && onCreateIdea && (
              <form
                dir={textDir}
                onSubmit={submitIdea}
                className="absolute w-[240px] rounded-[14px] border border-dashed border-foreground/25 bg-surface-subtle px-4 py-3.5 focus-within:border-solid focus-within:border-foreground/40"
                style={{
                  left: composerPos.x + offX,
                  top: composerPos.y + offY,
                  transform: 'translate(-50%, -50%)',
                }}
              >
                <span className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="brainstorm-new-idea"
                    className="min-w-0 truncate text-xs text-muted-foreground"
                  >
                    {replyTo
                      ? t('appViews.brainstorm.replyTo', { title: truncate(replyTo.title, 24) })
                      : t('appViews.brainstorm.newIdea')}
                  </label>
                  {replyTo && (
                    <button
                      type="button"
                      onClick={() => onNodeSelect(null)}
                      aria-label={t('appViews.brainstorm.replyToSeed')}
                      title={t('appViews.brainstorm.replyToSeed')}
                      className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </span>
                <input
                  ref={composerInputRef}
                  id="brainstorm-new-idea"
                  type="text"
                  dir="auto"
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setComposerText('')
                      e.currentTarget.blur()
                    }
                  }}
                  placeholder={t('appViews.brainstorm.newIdeaPlaceholder')}
                  className="mt-1 block w-full bg-transparent font-serif text-[17px] text-foreground outline-none placeholder:text-muted-foreground"
                />
              </form>
            )}

            <LiveCursors others={others} offset={{ x: offX, y: offY }} />
          </div>
        </div>
      </div>

      {/* View controls */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap-reverse items-end justify-between gap-2 md:inset-x-4 md:bottom-4">
        <div className="flex items-center gap-2">
          <div className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-border bg-card p-1 shadow-warm">
            <Button
              variant="ghost"
              size="icon-sm"
              className="rounded-full text-muted-foreground"
              onClick={() => zoomTo(scale - 0.1)}
              disabled={scale <= MIN_SCALE}
              aria-label={t('appViews.brainstorm.zoomOut')}
              title={t('appViews.brainstorm.zoomOut')}
            >
              <Minus className="size-3.5" />
            </Button>
            <span
              dir="ltr"
              className="min-w-[3.25rem] text-center font-mono text-xs tabular-nums text-muted-foreground"
              aria-live="polite"
            >
              {Math.round(scale * 100)} %
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              className="rounded-full text-muted-foreground"
              onClick={() => zoomTo(scale + 0.1)}
              disabled={scale >= MAX_SCALE}
              aria-label={t('appViews.brainstorm.zoomIn')}
              title={t('appViews.brainstorm.zoomIn')}
            >
              <Plus className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="rounded-full text-muted-foreground"
              onClick={fit}
              aria-label={t('brainstorm.fitToScreen')}
              title={t('brainstorm.fitToScreen')}
            >
              <Maximize2 className="size-3.5" />
            </Button>
          </div>
          {composerPos && onCreateIdea && (
            <Button
              variant="outline"
              onClick={focusComposer}
              className="pointer-events-auto h-[38px] rounded-full bg-card px-3.5 font-normal shadow-warm"
            >
              <Plus className="size-3.5" />
              {t('brainstorm.addIdea')}
            </Button>
          )}
        </div>
        {overlay ? <div className="pointer-events-auto min-w-0">{overlay}</div> : null}
      </div>
    </div>
  )
}
