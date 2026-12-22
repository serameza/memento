'use client'

import { motion } from 'motion/react'
import { ArrowRight, Waypoints } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { getNotebookHue } from '@/lib/theme/notebook-colors'
import {
  DashboardSection,
  DashboardSectionLink,
  LinkArrow,
} from '@/components/dashboard-widget-title-row'
import { localeForLanguage, useIsNarrow } from '@/components/dashboard-today-format'

interface Cluster {
  clusterId: number
  name?: string
  noteIds: string[]
}

interface BridgeNote {
  noteId: string
  bridgeScore: number
  clusterNames?: string[]
  note?: { id: string; title: string | null }
}

const EASE = [0.16, 1, 0.3, 1] as const
const CENTER = { x: 50, y: 48 }

/**
 * Hand-placed spots (percent of the map), largest theme first, so the map reads like the
 * design rather than a ring. `side`: the label goes beside the node instead of under it.
 */
type Spot = { x: number; y: number; side?: boolean }
const SPOTS: Spot[] = [
  { x: 25, y: 30 },
  { x: 75, y: 28 },
  { x: 44, y: 80, side: true },
  { x: 81, y: 68 },
  { x: 23, y: 72 },
  { x: 50, y: 15, side: true },
]
const SINGLE_SPOT: Spot = { x: 50, y: 42 }
/** Phones: two columns of three, labels always under the node, so nothing collides. */
const NARROW_SPOTS: Spot[] = [
  { x: 22, y: 12 },
  { x: 78, y: 12 },
  { x: 16, y: 46 },
  { x: 84, y: 46 },
  { x: 30, y: 78 },
  { x: 70, y: 78 },
]

/** One hue per theme, stable: the theme id goes through the notebook palette. */
function themeHue(clusterId: number) {
  return getNotebookHue({ id: `theme-${clusterId}` })
}

/** Gentle curve from the centre to a node. */
function spokePath(to: { x: number; y: number }, bend = 0.12) {
  const mx = (CENTER.x + to.x) / 2
  const my = (CENTER.y + to.y) / 2
  const dx = to.x - CENTER.x
  const dy = to.y - CENTER.y
  return `M ${CENTER.x} ${CENTER.y} Q ${mx - dy * bend} ${my + dx * bend} ${to.x} ${to.y}`
}

interface DashboardMindOrbitProps {
  clusters: Cluster[]
  bridgeNotes: BridgeNote[]
  loading?: boolean
  onOpenInsights: () => void
  onOpenCluster?: (clusterId: number) => void
  onNoteSelect: (id: string) => void
  prefersReducedMotion?: boolean
}

export function DashboardMindOrbit({
  clusters,
  bridgeNotes,
  loading,
  onOpenInsights,
  onOpenCluster,
  onNoteSelect,
  prefersReducedMotion,
}: DashboardMindOrbitProps) {
  const { t, language } = useLanguage()
  const locale = localeForLanguage(language)
  const narrow = useIsNarrow()
  const topClusters = [...clusters]
    .sort((a, b) => b.noteIds.length - a.noteIds.length)
    .slice(0, SPOTS.length)
  const maxCount = topClusters[0]?.noteIds.length || 1
  const topBridge = bridgeNotes.find((b) => b.note) ?? null
  const reduced = !!prefersReducedMotion
  const spots =
    topClusters.length === 1
      ? [SINGLE_SPOT]
      : (narrow ? NARROW_SPOTS : SPOTS).slice(0, topClusters.length)
  const hasGraph = !loading && topClusters.length > 0

  // The two themes the bridge note ties together, when both are on the map.
  const bridgeEnds = (() => {
    const names = topBridge?.clusterNames ?? []
    if (names.length < 2) return null
    const a = topClusters.findIndex((c) => c.name === names[0])
    const b = topClusters.findIndex((c) => c.name === names[1])
    return a >= 0 && b >= 0 && a !== b ? ([spots[a], spots[b]] as const) : null
  })()

  return (
    <DashboardSection
      widgetId="mind-map"
      title={t('todayView.ideasMap')}
      meta={
        hasGraph
          ? t('todayView.themesCount', { count: clusters.length.toLocaleString(locale) })
          : null
      }
      actions={
        hasGraph ? (
          <DashboardSectionLink onClick={onOpenInsights}>
            {t('todayView.openFullMap')} <LinkArrow />
          </DashboardSectionLink>
        ) : undefined
      }
    >
      <div className="rounded-[18px] bg-surface-subtle px-4 pb-4 pt-5 sm:px-5">
        {loading ? (
          <div className="relative h-[270px] sm:h-[300px]" aria-hidden>
            {SPOTS.map((p, i) => (
              <div
                key={i}
                className="absolute size-10 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-muted motion-reduce:animate-none"
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
              />
            ))}
          </div>
        ) : topClusters.length === 0 ? (
          <div className="flex min-h-[220px] flex-col items-center justify-center gap-4 text-center">
            <svg viewBox="0 0 160 84" className="h-[84px] w-[160px]" aria-hidden>
              <path
                d="M80 42 Q 50 26 22 30 M80 42 Q 110 20 128 14 M80 42 Q 104 64 120 74"
                stroke="var(--border)"
                fill="none"
              />
              <circle cx="22" cy="30" r="7" fill="var(--background)" stroke="var(--border)" />
              <circle cx="128" cy="14" r="9" fill="var(--background)" stroke="var(--border)" />
              <circle cx="120" cy="74" r="5" fill="var(--background)" stroke="var(--border)" />
              <circle cx="80" cy="42" r="3" fill="var(--faint-foreground)" />
            </svg>
            <div className="max-w-[320px]">
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                {t('homeDashboard.mindMapEmpty')}
              </p>
              <button
                type="button"
                onClick={onOpenInsights}
                className="mt-2 inline-flex h-7 items-center gap-1 rounded-md px-2 text-[13px] font-medium text-foreground transition-colors duration-150 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t('todayView.openFullMap')}
                <ArrowRight size={12} className="rtl:rotate-180" aria-hidden />
              </button>
            </div>
          </div>
        ) : (
          // Geometry is placed in LTR coordinates; labels keep their own direction.
          <div className="relative h-[340px] sm:h-[300px]" dir="ltr">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden
            >
              {spots.map((point, idx) => (
                <motion.path
                  key={`spoke-${topClusters[idx].clusterId}`}
                  d={spokePath(point, idx % 2 ? -0.14 : 0.14)}
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth={1.2}
                  vectorEffect="non-scaling-stroke"
                  initial={reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{
                    duration: reduced ? 0 : 0.4,
                    delay: reduced ? 0 : 0.08 + idx * 0.04,
                    ease: EASE,
                  }}
                />
              ))}
              {bridgeEnds && (
                <path
                  d={`M ${bridgeEnds[0].x} ${bridgeEnds[0].y} Q ${CENTER.x} ${(bridgeEnds[0].y + bridgeEnds[1].y) / 2 + 22} ${bridgeEnds[1].x} ${bridgeEnds[1].y}`}
                  fill="none"
                  className="stroke-ai"
                  strokeWidth={1.4}
                  strokeDasharray="4 4"
                  vectorEffect="non-scaling-stroke"
                  opacity={0.7}
                />
              )}
            </svg>

            <div
              className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-4 ring-surface-subtle"
              style={{ left: `${CENTER.x}%`, top: `${CENTER.y}%` }}
              aria-hidden
            />

            {topClusters.map((cluster, idx) => {
              const hue = themeHue(cluster.clusterId)
              const ratio = cluster.noteIds.length / maxCount
              const core = Math.round(26 + ratio * 22) // 26 → 48 px
              const halo = Math.round(core * 1.6)
              const label = cluster.name?.trim() || t('homeDashboard.theme')
              const spot = spots[idx]
              return (
                <motion.button
                  key={cluster.clusterId}
                  type="button"
                  onClick={() =>
                    onOpenCluster ? onOpenCluster(cluster.clusterId) : onOpenInsights()
                  }
                  className={cn(
                    'group/node absolute z-[1] flex items-center rounded-xl p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    spot.side ? 'flex-row gap-1' : 'w-[112px] flex-col gap-0.5 sm:w-[150px]',
                  )}
                  aria-label={`${label} · ${cluster.noteIds.length} ${t('homeDashboard.notes')}`}
                  title={label}
                  style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                  initial={
                    reduced
                      ? {
                          x: spot.side ? -(halo / 2 + 4) : '-50%',
                          y: spot.side ? '-50%' : -(halo / 2 + 4),
                        }
                      : {
                          x: spot.side ? -(halo / 2 + 4) : '-50%',
                          y: spot.side ? '-50%' : -(halo / 2 + 4),
                          scale: 0.9,
                          opacity: 0,
                        }
                  }
                  animate={{
                    x: spot.side ? -(halo / 2 + 4) : '-50%',
                    y: spot.side ? '-50%' : -(halo / 2 + 4),
                    scale: 1,
                    opacity: 1,
                  }}
                  transition={{
                    duration: reduced ? 0 : 0.3,
                    delay: reduced ? 0 : 0.12 + idx * 0.04,
                    ease: EASE,
                  }}
                >
                  <span
                    className="relative flex shrink-0 items-center justify-center"
                    style={{ width: halo, height: halo }}
                  >
                    <span
                      className="absolute inset-0 rounded-full opacity-[0.18] transition-transform duration-150 ease-out group-hover/node:scale-110 motion-reduce:transition-none dark:opacity-25"
                      style={{ backgroundColor: hue.solid }}
                      aria-hidden
                    />
                    <span
                      className="relative flex items-center justify-center rounded-full font-mono text-xs font-medium tabular-nums text-white"
                      style={{ width: core, height: core, backgroundColor: hue.solid }}
                    >
                      {cluster.noteIds.length.toLocaleString(locale)}
                    </span>
                  </span>
                  <span
                    dir="auto"
                    className={cn(
                      'line-clamp-2 text-[13px] leading-snug text-foreground transition-colors duration-150 group-hover/node:text-primary motion-reduce:transition-none',
                      spot.side ? 'max-w-[120px] text-start sm:max-w-[132px]' : 'text-center',
                    )}
                  >
                    {label}
                  </span>
                </motion.button>
              )
            })}
          </div>
        )}

        {/* Bridge note: the note that ties two themes together, as a white card under the map. */}
        {hasGraph && topBridge?.note && (
          <button
            type="button"
            onClick={() => onNoteSelect(topBridge.noteId)}
            className="group/bridge mt-2.5 flex w-full items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-3 text-start transition-shadow duration-150 ease-out hover:shadow-warm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
          >
            <span
              className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-ai-soft text-ai"
              aria-hidden
            >
              <Waypoints size={16} strokeWidth={1.75} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-ai">{t('todayView.bridgeFound')}</span>
              <span className="block truncate text-sm font-medium text-foreground transition-colors duration-150 group-hover/bridge:text-primary">
                {topBridge.clusterNames && topBridge.clusterNames.length >= 2
                  ? t('todayView.bridgeLine', {
                      title: topBridge.note.title || t('homeDashboard.untitled'),
                      a: topBridge.clusterNames[0],
                      b: topBridge.clusterNames[1],
                    })
                  : t('todayView.quoted', {
                      text: topBridge.note.title || t('homeDashboard.untitled'),
                    })}
              </span>
            </span>
            <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
              {new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(
                topBridge.bridgeScore,
              )}
            </span>
          </button>
        )}
      </div>
    </DashboardSection>
  )
}
