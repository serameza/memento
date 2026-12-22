'use client'

import Link from 'next/link'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { getNotebookHue } from '@/lib/theme/notebook-colors'
import type { JournalEntry } from '@/app/(main)/agents/actions'
import {
  formatMoment,
  plural,
  resolveStoredLabel,
  useMounted,
} from '@/components/agents/agent-format'

const SLOT = '\u0001'

/**
 * « Journal »: the latest runs of all agents on a vertical timeline. Teal dot (AI colour) for a
 * success, `destructive` for a failure, neutral while running. Sentences are composed from the
 * run itself (status, produced note, proposals made), never by AI.
 */
export function AgentJournal({
  entries,
  onOpenLogs,
}: {
  entries: JournalEntry[]
  onOpenLogs: (agentId: string, agentName: string) => void
}) {
  const { t, language } = useLanguage()
  const mounted = useMounted()

  return (
    <section aria-labelledby="agents-journal" className="flex min-w-0 flex-col gap-3.5">
      <h2 id="agents-journal" className="text-[15px] font-semibold text-foreground">
        {t('appViews.agents.journal')}
      </h2>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('appViews.agents.journalEmpty')}</p>
      ) : (
        <ol className="ms-[5px] flex flex-col gap-[18px] border-s border-foreground/[0.13] ps-[18px]">
          {entries.map((entry) => {
            const name = resolveStoredLabel(t, entry.agent.name)
            const dot =
              entry.status === 'success'
                ? 'bg-ai'
                : entry.status === 'failure'
                  ? 'bg-destructive'
                  : 'bg-faint-foreground'
            return (
              <li key={entry.id} className="relative">
                <span
                  aria-hidden
                  className={cn(
                    'absolute -start-[24.5px] top-[5px] size-[11px] rounded-full border-2 border-background',
                    dot,
                  )}
                />
                <span className="block min-h-[18px] font-mono text-xs text-muted-foreground">
                  {mounted ? formatMoment(entry.createdAt, language) : ''}
                </span>
                <p className="mt-0.5 text-sm leading-relaxed text-foreground">
                  <span className="sr-only">{t(`agents.status.${entry.status}`)} · </span>
                  {sentenceOf(entry, name)}
                </p>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )

  function sentenceOf(entry: JournalEntry, name: string) {
    if (entry.status === 'failure') {
      return (
        <>
          {t('appViews.agents.journalFailure', { name })}{' '}
          <button
            type="button"
            onClick={() => onOpenLogs(entry.agent.id, name)}
            className="rounded-sm text-destructive underline decoration-destructive/40 underline-offset-[3px] transition-colors hover:decoration-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('appViews.agents.seeDetail')}
          </button>
        </>
      )
    }
    if (entry.status === 'running' || entry.status === 'pending') {
      return t('appViews.agents.journalRunning', { name })
    }
    if (entry.proposals > 0) {
      return plural(t, language, 'appViews.agents.journalProposals', entry.proposals, { name })
    }
    if (entry.note) {
      const title = entry.note.title?.trim() || t('notes.untitled')
      const nb = entry.note.notebook
      const sentence = nb
        ? t('appViews.agents.journalNoteIn', { name, note: SLOT, notebook: nb.name })
        : t('appViews.agents.journalNote', { name, note: SLOT })
      const [before, after = ''] = sentence.split(SLOT)
      const hue = nb ? getNotebookHue(nb) : null
      return (
        <>
          {before}
          <Link
            href={`/home?openNote=${encodeURIComponent(entry.note.id)}`}
            className="rounded-sm underline decoration-1 underline-offset-[3px] transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            style={{ textDecorationColor: hue ? `${hue.solid}80` : undefined }}
          >
            {title}
          </Link>
          {after}
        </>
      )
    }
    return t('appViews.agents.journalSuccess', { name })
  }
}
