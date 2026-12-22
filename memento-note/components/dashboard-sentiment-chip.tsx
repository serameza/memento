'use client'

import type { LucideIcon } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import {
  DashboardSection,
  DashboardRowsSkeleton,
  dashboardRowClass,
} from '@/components/dashboard-widget-title-row'

interface EmotionMeta {
  Icon: LucideIcon
}

interface SentimentRelatedNote {
  id: string
  title: string | null
  notebookId: string | null
}

interface DashboardSentimentChipProps {
  available: boolean
  loading?: boolean
  dominantEmotion?: string
  summary?: string
  emotions?: Record<string, number>
  emotionMeta: Record<string, EmotionMeta>
  relatedNotes?: SentimentRelatedNote[]
  onSelectNote?: (id: string, notebookId: string | null) => void
  /** Header action (e.g. hide the module). */
  actions?: React.ReactNode
}

/** "Mood of the week", read by the AI from recent notes (opt-in). */
export function DashboardSentimentChip({
  available,
  loading,
  dominantEmotion,
  summary,
  emotions,
  emotionMeta,
  relatedNotes = [],
  onSelectNote,
  actions,
}: DashboardSentimentChipProps) {
  const { t } = useLanguage()
  const meta = dominantEmotion ? emotionMeta[dominantEmotion] || emotionMeta.reflective : null
  const Icon = meta?.Icon

  return (
    <DashboardSection widgetId="sentiment" title={t('todayView.weekTone')} actions={actions}>
      {loading ? (
        <DashboardRowsSkeleton rows={2} />
      ) : !available || !dominantEmotion ? (
        <p className="py-1 text-[13px] leading-relaxed text-muted-foreground">
          {t('homeDashboard.notEnoughNotes')}
        </p>
      ) : (
        <div className="space-y-3">
          <p className="font-serif text-xl leading-[1.35] text-body-ink line-clamp-4">
            {summary?.trim() || t(`homeDashboard.emotions.${dominantEmotion}`)}
          </p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            {Icon ? (
              <Icon size={14} strokeWidth={1.75} className="shrink-0 text-ai" aria-hidden />
            ) : null}
            <p className="text-[13px] text-foreground">
              {t(`homeDashboard.emotions.${dominantEmotion}`)}
            </p>
            <p className="min-w-0 text-xs text-muted-foreground">
              · {t('homeDashboard.sentimentDominant')}
            </p>
          </div>

          {emotions && (
            <div className="space-y-1.5">
              {Object.entries(emotions)
                .sort(([, a], [, b]) => b - a)
                .slice(0, 3)
                .map(([key, val]) => (
                  <div key={key} className="flex items-center gap-3">
                    <span className="w-24 truncate text-xs text-muted-foreground">
                      {t(`homeDashboard.emotions.${key}`)}
                    </span>
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-ai"
                        style={{ width: `${Math.min(val * 100, 100)}%` }}
                      />
                    </div>
                    <span className="w-9 text-end font-mono text-xs tabular-nums text-muted-foreground">
                      {Math.round(Math.min(val, 1) * 100)}%
                    </span>
                  </div>
                ))}
            </div>
          )}

          {relatedNotes.length > 0 && onSelectNote && (
            <div>
              <p className="mb-0.5 text-xs text-muted-foreground">
                {t('homeDashboard.sentimentFromNotes')}
              </p>
              <ul>
                {relatedNotes.slice(0, 3).map((note) => (
                  <li key={note.id}>
                    <button
                      type="button"
                      onClick={() => onSelectNote(note.id, note.notebookId)}
                      className={cn(dashboardRowClass, 'py-1.5')}
                    >
                      <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">
                        {note.title?.trim() || t('homeDashboard.untitled')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </DashboardSection>
  )
}
