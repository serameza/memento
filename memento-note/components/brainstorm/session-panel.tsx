'use client'

import React from 'react'
import { Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ActivityFeed } from '@/components/brainstorm/activity-feed'
import { branchHue, branchLabel } from '@/components/brainstorm/branch-colors'
import type { BrainstormActivityItem } from '@/types/brainstorm'

type T = (key: string, params?: Record<string, string | number>) => string

/** Right panel of a session: branches, activity, then "Ready to wrap up?". */
export function SessionPanel({
  ideas,
  activities,
  t,
  language,
  canSummarize,
  onSummarize,
  summarizing,
  notebookName,
  exportedNote,
  onOpenNote,
}: {
  ideas: { waveNumber: number }[]
  activities: BrainstormActivityItem[]
  t: T
  language: string
  canSummarize: boolean
  onSummarize: () => void
  summarizing: boolean
  notebookName: string
  exportedNote?: { id: string; title: string | null } | null
  onOpenNote: (id: string) => void
}) {
  const counts = new Map<number, number>()
  for (const i of ideas) counts.set(i.waveNumber || 1, (counts.get(i.waveNumber || 1) ?? 0) + 1)
  const waves = [...new Set([1, 2, 3, ...counts.keys()])].sort((a, b) => a - b)

  return (
    <div className="flex flex-col gap-6 px-5 pt-5 pb-8 md:px-[22px] md:pt-[22px]">
      <section className="flex flex-col gap-2.5" aria-labelledby="bs-branches">
        <h2 id="bs-branches" className="text-[15px] font-semibold text-foreground">
          {t('appViews.brainstorm.branches')}
        </h2>
        {waves.map((w) => (
          <div key={w} className="flex items-center gap-2.5 text-sm text-foreground">
            <span
              aria-hidden
              className="size-2.5 shrink-0 rounded-[3px]"
              style={{ background: branchHue(w).solid }}
            />
            <span className="min-w-0 flex-1 truncate">{branchLabel(w, t)}</span>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {counts.get(w) ?? 0}
            </span>
          </div>
        ))}
      </section>

      <section className="flex flex-col" aria-labelledby="bs-activity">
        <h2 id="bs-activity" className="mb-2 text-[15px] font-semibold text-foreground">
          {t('brainstorm.activityTitle')}
        </h2>
        <ActivityFeed activities={activities} t={t} language={language} />
      </section>

      {canSummarize && (
        <section
          className="flex flex-col gap-2.5 rounded-[14px] border border-border bg-card p-4"
          aria-labelledby="bs-ready"
        >
          <h2 id="bs-ready" className="text-[13px] font-semibold text-foreground">
            {t('appViews.brainstorm.readyTitle')}
          </h2>
          <p className="text-[13px] leading-[1.55] text-muted-foreground">
            {t('appViews.brainstorm.readyBody', { notebook: notebookName })}
          </p>
          {exportedNote && (
            <button
              type="button"
              onClick={() => onOpenNote(exportedNote.id)}
              className="truncate rounded-sm text-start text-[13px] text-foreground underline decoration-border underline-offset-4 transition-colors duration-150 hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('appViews.brainstorm.alreadyExported', {
                title: exportedNote.title || t('brainstorm.exportDefaultNoteTitle'),
              })}
            </button>
          )}
          <Button
            variant="ai"
            className="mt-1 h-9 w-full"
            onClick={onSummarize}
            disabled={summarizing}
          >
            <Sparkles className="size-3.5" />
            {t('appViews.brainstorm.summarize')}
          </Button>
        </section>
      )}
    </div>
  )
}
