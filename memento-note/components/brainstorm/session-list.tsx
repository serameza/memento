'use client'

import React from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GeneratedCover } from '@/components/generated-cover'
import { NOTEBOOK_HUES, hashString } from '@/lib/theme/notebook-colors'
import type { BrainstormSessionListItem } from '@/types/brainstorm'
import { VIEW_FRAME_CLASS, VIEW_TOP_CLASS } from '@/components/view-header'
import { cn } from '@/lib/utils'

type T = (key: string, params?: Record<string, string | number>) => string
type ListItem = BrainstormSessionListItem & { _owned?: boolean }

/** Landing of /brainstorm: start a session, then every session as a card with its cover. */
export function SessionList({
  sessions,
  loading,
  seedInput,
  onSeedChange,
  onStart,
  isGenerating,
  onOpen,
  t,
  language,
}: {
  sessions: ListItem[] | undefined
  loading: boolean
  seedInput: string
  onSeedChange: (value: string) => void
  onStart: (seed?: string) => void
  isGenerating: boolean
  onOpen: (id: string) => void
  t: T
  language: string
}) {
  const examples = [
    t('brainstorm.exampleSeed1'),
    t('brainstorm.exampleSeed2'),
    t('brainstorm.exampleSeed3'),
  ]
  const count = sessions?.length ?? 0

  return (
    <div className="h-full overflow-y-auto bg-background">
      <div className={cn(VIEW_FRAME_CLASS, VIEW_TOP_CLASS, 'pb-16')}>
        <p className="font-mono text-xs text-muted-foreground">
          {t('appViews.brainstorm.kicker')}
          {count > 0 ? ` · ${t('appViews.brainstorm.sessionsCount', { count })}` : ''}
        </p>
        <h1 className="mt-1.5 font-serif text-[44px] font-normal leading-[1.02] tracking-[-0.025em] text-foreground md:text-[60px]">
          {t('appViews.brainstorm.landingTitle')}
        </h1>
        <p className="mt-4 max-w-2xl font-serif text-[20px] leading-[1.45] text-body-ink md:text-[23px]">
          {t('appViews.brainstorm.landingIntro')}
        </p>

        <form
          className="mt-8 max-w-[760px] rounded-[18px] border border-border bg-card p-5 shadow-warm md:p-6"
          onSubmit={(e) => {
            e.preventDefault()
            onStart()
          }}
        >
          <label htmlFor="brainstorm-seed" className="text-xs text-muted-foreground">
            {t('appViews.brainstorm.composerLabel')}
          </label>
          <input
            id="brainstorm-seed"
            type="text"
            dir="auto"
            value={seedInput}
            onChange={(e) => onSeedChange(e.target.value)}
            placeholder={t('appViews.brainstorm.composerPlaceholder')}
            className="mt-1 block w-full bg-transparent font-serif text-[19px] leading-snug text-foreground outline-none placeholder:text-muted-foreground sm:text-[22px] md:text-[26px]"
          />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div className="flex min-w-0 flex-wrap gap-1.5">
              {!seedInput.trim() &&
                examples.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => onSeedChange(example)}
                    className="rounded-full bg-muted px-3 py-1 text-[13px] text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {example}
                  </button>
                ))}
            </div>
            <div className="ms-auto flex items-center gap-3">
              <Button
                type="submit"
                variant="ai"
                className="h-9 px-4"
                disabled={isGenerating || !seedInput.trim()}
              >
                {isGenerating ? (
                  <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
                ) : (
                  <Sparkles className="size-3.5" />
                )}
                {t('appViews.brainstorm.start')}
              </Button>
            </div>
          </div>
          <AnimatePresence>
            {isGenerating && (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="mt-3 text-[13px] text-ai"
                role="status"
              >
                {t('brainstorm.generating')}
              </motion.p>
            )}
          </AnimatePresence>
        </form>

        <section className="mt-14" aria-labelledby="brainstorm-sessions-title">
          <h2 id="brainstorm-sessions-title" className="text-[15px] font-semibold text-foreground">
            {t('appViews.brainstorm.yourSessions')}
          </h2>
          {loading ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-[236px] animate-pulse rounded-[16px] bg-surface-subtle motion-reduce:animate-none"
                />
              ))}
            </div>
          ) : count === 0 ? (
            <p className="mt-3 max-w-md text-sm text-muted-foreground">
              {t('appViews.brainstorm.noSessionsBody')}
            </p>
          ) : (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {sessions!.map((s) => {
                const hue = NOTEBOOK_HUES[hashString(s.id) % NOTEBOOK_HUES.length]
                const date = new Date(s.updatedAt).toLocaleDateString(language, {
                  day: 'numeric',
                  month: 'short',
                })
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(s.id)}
                      className="group flex h-full w-full flex-col overflow-hidden rounded-[16px] border border-border bg-card text-start transition-shadow duration-150 ease-out hover:shadow-warm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                    >
                      <div className="h-[112px] w-full overflow-hidden">
                        <GeneratedCover seed={s.id} hue={hue} />
                      </div>
                      <div className="flex flex-1 flex-col gap-1.5 p-4">
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {t('appViews.brainstorm.metaIdeas', {
                            count: s.activeIdeas ?? s.totalIdeas ?? 0,
                          })}{' '}
                          · {date}
                        </span>
                        <span
                          dir="auto"
                          className="line-clamp-2 text-start font-serif text-[20px] leading-[1.25] text-foreground"
                        >
                          {s.seedIdea}
                        </span>
                        {s._owned === false && (
                          <span className="mt-auto self-start rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                            {t('appViews.brainstorm.shared')}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
