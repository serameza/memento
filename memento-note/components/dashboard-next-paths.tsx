'use client'

import {
  ArrowRight,
  GitBranch,
  Lightbulb,
  Link2,
  BookOpen,
  Inbox,
  GraduationCap,
  Compass,
  Plus,
  Sparkles,
  PenLine,
  Loader2,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { DashboardSection, DashboardRowsSkeleton } from '@/components/dashboard-widget-title-row'
import type { DashboardPath, DashboardPathType } from '@/lib/dashboard/path-types'

/** Paths that come from the AI (links, bridges, research) show their icon in the AI colour. */
const TYPE_META: Record<DashboardPathType, { Icon: LucideIcon; ai?: boolean }> = {
  continue: { Icon: PenLine },
  connect: { Icon: Link2, ai: true },
  'add-link': { Icon: Plus, ai: true },
  bridge: { Icon: GitBranch, ai: true },
  research: { Icon: Sparkles, ai: true },
  explore: { Icon: Compass },
  organize: { Icon: Inbox },
  review: { Icon: GraduationCap },
  resurface: { Icon: Lightbulb, ai: true },
  daily: { Icon: BookOpen },
}

interface DashboardNextPathsProps {
  paths: DashboardPath[]
  loading?: boolean
  enriching?: boolean
  focusNoteTitle?: string | null
  onAction: (path: DashboardPath) => void
  prefersReducedMotion?: boolean
}

export function DashboardNextPaths({
  paths,
  loading,
  enriching,
  focusNoteTitle,
  onAction,
}: DashboardNextPathsProps) {
  const { t } = useLanguage()
  const visible = paths.slice(0, 5)

  return (
    <DashboardSection
      widgetId="next-paths"
      title={t('homeDashboard.pathsTitle')}
      actions={
        enriching && !loading ? (
          <span
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
            role="status"
          >
            <Loader2 size={12} className="animate-spin motion-reduce:animate-none" aria-hidden />
            <span className="hidden sm:inline">{t('homeDashboard.pathsEnriching')}</span>
          </span>
        ) : undefined
      }
    >
      {focusNoteTitle && !loading && visible.length > 0 ? (
        <p className="-mt-2 mb-1 truncate text-[13px] text-muted-foreground">
          {t('homeDashboard.pathsFromNote', { title: focusNoteTitle })}
        </p>
      ) : null}

      {loading ? (
        <DashboardRowsSkeleton rows={3} />
      ) : visible.length === 0 ? (
        <p className="py-1 text-[13px] leading-relaxed text-muted-foreground">
          {t('homeDashboard.pathsEmpty')}
        </p>
      ) : (
        <ul className="border-b border-border">
          {visible.map((path, idx) => {
            const meta = TYPE_META[path.type] ?? TYPE_META.continue
            const Icon = meta.Icon
            const actionLabel = t(`homeDashboard.pathActions.${path.actionKey}`)
            const first = idx === 0
            return (
              <li key={path.id} className={cn(!first && 'border-t border-border')}>
                <button
                  type="button"
                  onClick={() => onAction(path)}
                  className="group/row relative -mx-3 flex w-[calc(100%+1.5rem)] items-center gap-3.5 rounded-xl px-3 py-3.5 text-start transition-colors duration-150 ease-out hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                >
                  <span
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-[10px]',
                      meta.ai ? 'bg-ai-soft text-ai' : 'border border-border text-muted-foreground',
                    )}
                    aria-hidden
                  >
                    <Icon size={16} strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {path.title}
                    </span>
                    <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                      {path.description || t(`homeDashboard.pathTypes.${path.type}`)}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'shrink-0 items-center gap-1 text-[13px] font-medium transition-colors duration-150 ease-out motion-reduce:transition-none',
                      first
                        ? 'inline-flex text-primary'
                        : 'inline-flex text-muted-foreground group-hover/row:text-primary group-focus-visible/row:text-primary',
                    )}
                  >
                    <span className="max-sm:sr-only">{actionLabel}</span>
                    <ArrowRight size={14} className="rtl:rotate-180" aria-hidden />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </DashboardSection>
  )
}
