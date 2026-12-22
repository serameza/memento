'use client'

import React from 'react'
import { Check, FileText, Globe, Lock, Sparkles, Star, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { branchHue, branchLabel, isProposal } from '@/components/brainstorm/branch-colors'
import type { BrainstormIdea, BrainstormNoteRef } from '@/types/brainstorm'

type T = (key: string, params?: Record<string, string | number>) => string

/** Selected idea: what it says, where it comes from, what to do with it. */
export function IdeaDetail({
  idea,
  t,
  canEdit,
  isGuest,
  onClose,
  onStar,
  starPending,
  onDeepen,
  deepenPending,
  onConvert,
  convertPending,
  onDismiss,
  onOpenNote,
}: {
  idea: BrainstormIdea
  t: T
  canEdit: boolean
  isGuest: boolean
  onClose: () => void
  onStar: () => void
  starPending: boolean
  onDeepen: () => void
  deepenPending: boolean
  onConvert: () => void
  convertPending: boolean
  onDismiss: () => void
  onOpenNote: (noteId: string) => void
}) {
  const hue = branchHue(idea.waveNumber)
  const proposal = isProposal(idea)
  const author =
    idea.creator?.name ||
    (idea.createdByType === 'human' ? t('brainstorm.humanIdea') : t('brainstorm.aiIdea'))

  return (
    <div className="px-5 pt-4 pb-7 md:px-[22px] md:pt-[22px]">
      <div className="mb-4 flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-[3px]"
            style={{ background: hue.solid }}
          />
          <span className="truncate">{branchLabel(idea.waveNumber, t)}</span>
        </span>
        <div className="flex items-center gap-0.5">
          {idea.status === 'converted' && (
            <span className="me-1 inline-flex items-center gap-1 text-xs text-success">
              <Check className="size-3" />
              {t('brainstorm.noteCreated')}
            </span>
          )}
          {canEdit && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onStar}
              disabled={starPending}
              aria-pressed={!!idea.isStarred}
              className={cn(
                'rounded-full',
                idea.isStarred
                  ? 'text-warning hover:text-warning'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              title={idea.isStarred ? t('brainstorm.unstar') : t('brainstorm.star')}
              aria-label={idea.isStarred ? t('brainstorm.unstar') : t('brainstorm.star')}
            >
              <Star className={cn('size-4', idea.isStarred && 'fill-current')} />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            className="rounded-full text-muted-foreground hover:text-foreground"
            title={t('common.close')}
            aria-label={t('common.close')}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      <h2
        dir="auto"
        className="font-serif text-[26px] font-normal leading-[1.2] tracking-[-0.015em] text-foreground"
      >
        {idea.title}
      </h2>

      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-muted-foreground">
        {idea.createdByType === 'human' ? (
          <span>{author}</span>
        ) : (
          <span className="inline-flex items-center gap-1 text-ai">
            <Sparkles className="size-3" aria-hidden />
            {proposal ? t('appViews.brainstorm.aiProposed') : t('brainstorm.aiIdea')}
          </span>
        )}
        {idea.noveltyScore != null && (
          <>
            <span aria-hidden>·</span>
            <span className="tabular-nums">
              {t('brainstorm.novelty')} {idea.noveltyScore}/10
            </span>
          </>
        )}
      </p>

      {idea.description && idea.description !== idea.title && (
        <p dir="auto" className="mt-5 font-serif text-[17px] leading-[1.55] text-body-ink">
          {idea.description}
        </p>
      )}

      {idea.connectionToSeed && (
        <section className="mt-6">
          <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">
            {t('brainstorm.originConnection')}
          </h3>
          <p
            className="border-s-2 ps-3 font-serif text-[15px] italic leading-relaxed text-body-ink"
            style={{ borderColor: hue.solid }}
          >
            {idea.connectionToSeed}
          </p>
        </section>
      )}

      {idea.noteRefs && idea.noteRefs.length > 0 && (
        <section className="mt-6">
          <h3 className="mb-1 text-xs font-medium text-muted-foreground">
            {t('brainstorm.ideaOrigin')}
          </h3>
          <ul className="divide-y divide-border">
            {idea.noteRefs.map((ref: BrainstormNoteRef) => {
              const isPositive = ref.relation === 'derived_from' || ref.relation === 'extends'
              const isNegative = ref.relation === 'opposes'
              const relColor = isPositive
                ? 'text-success'
                : isNegative
                  ? 'text-destructive'
                  : 'text-warning'
              const isRestricted = (ref.visibility || 'participants') === 'owner_only'
              return (
                <li key={ref.id} className="flex items-start gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={cn('rounded-md bg-muted px-1.5 py-0.5 text-xs', relColor)}>
                        {t(`brainstorm.${ref.relation}`)}
                      </span>
                      {isRestricted && !isGuest && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                          <Lock className="size-3" /> {t('brainstorm.ownerBadge')}
                        </span>
                      )}
                    </div>
                    {ref.note ? (
                      <p className="mt-1 truncate text-sm font-medium text-foreground">
                        {ref.note.title || t('notes.untitled')}
                      </p>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {t('brainstorm.noNoteLink')}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {ref.explanation}
                    </p>
                  </div>
                  {ref.noteId && (
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => onOpenNote(ref.noteId!)}
                      className="shrink-0 rounded-full text-muted-foreground hover:text-foreground"
                    >
                      {t('brainstorm.viewNote')}
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {canEdit && (
        <div className="mt-8 flex flex-col gap-2 border-t border-border pt-5">
          <div className="flex flex-col gap-2">
            <Button variant="ai" className="h-9 w-full" onClick={onDeepen} disabled={deepenPending}>
              <Sparkles className="size-3.5" />
              {deepenPending ? t('brainstorm.deepening') : t('appViews.brainstorm.develop')}
            </Button>
            <Button
              variant="outline"
              className="h-9 w-full rounded-full"
              onClick={onConvert}
              disabled={idea.status === 'converted' || convertPending}
            >
              <FileText className="size-3.5" />
              {convertPending ? t('brainstorm.converting') : t('brainstorm.extract')}
            </Button>
          </div>
          <Button
            variant="ghost"
            onClick={onDismiss}
            className="rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            {t('appViews.brainstorm.discard')}
          </Button>
        </div>
      )}

      {isGuest && (
        <div className="mt-6 flex items-start gap-2 rounded-xl bg-muted px-3 py-2.5 text-xs text-muted-foreground">
          <Globe className="mt-px size-3.5 shrink-0" />
          <span>{t('brainstorm.guestReadOnlyNotice')}</span>
        </div>
      )}
    </div>
  )
}
