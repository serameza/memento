'use client'

import { Fragment, useState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { usePlural } from '@/lib/i18n/use-plural'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useNotebooks } from '@/context/notebooks-context'
import { getNotebookHue } from '@/lib/theme/notebook-colors'
import { acceptAllInboxProposals, decideInboxProposal } from '@/app/actions/agent-proposals'
import type { OverviewProposal } from '@/app/(main)/agents/actions'
import {
  formatMoment,
  hueOf,
  localeForLanguage,
  resolveStoredLabel,
  useMounted,
} from '@/components/agents/agent-format'

const PREVIEW = 4
const SLOT = '\u0001'

/**
 * "To review": changes proposed by the sorting agent, as cards. Only what the logic allows:
 * accept or ignore (one by one, or all at once). Nothing is applied before the user accepts.
 */
export function AgentProposals({
  proposals,
  onChanged,
  id,
}: {
  proposals: OverviewProposal[]
  onChanged: () => void
  id?: string
}) {
  const { t, language } = useLanguage()
  const tp = usePlural()
  const { refreshNotebooks } = useNotebooks()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [busyAll, setBusyAll] = useState(false)
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [showAll, setShowAll] = useState(false)
  const mounted = useMounted()

  const list = proposals.filter((p) => !hidden.has(p.id))
  if (list.length === 0) return null
  const visible = showAll ? list : list.slice(0, PREVIEW)
  const locale = localeForLanguage(language)

  const afterChange = (applied: boolean) => {
    onChanged()
    if (applied) void refreshNotebooks()
  }

  const decide = async (proposal: OverviewProposal, accept: boolean) => {
    setBusyId(proposal.id)
    try {
      const outcome = await decideInboxProposal(proposal.id, accept)
      setHidden((prev) => new Set(prev).add(proposal.id))
      if (outcome === 'expired') toast.info(t('agents.triage.expired'))
      afterChange(outcome === 'accepted')
    } catch {
      toast.error(t('agents.triage.error'))
    } finally {
      setBusyId(null)
    }
  }

  const acceptAll = async () => {
    setBusyAll(true)
    try {
      const { accepted } = await acceptAllInboxProposals()
      toast.success(tp('agents.triage.acceptedAll', accepted))
      setHidden(new Set(proposals.map((p) => p.id)))
      afterChange(accepted > 0)
    } catch {
      toast.error(t('agents.triage.error'))
    } finally {
      setBusyAll(false)
    }
  }

  const quoted = (text: string) => t('appViews.agents.quoted', { text })
  const listOf = (items: string[]) => {
    try {
      return new Intl.ListFormat(locale, { type: 'conjunction' }).format(items)
    } catch {
      return items.join(', ')
    }
  }

  /** Splits a translated sentence around the {notebook} slot to insert the coloured notebook. */
  const withNotebook = (sentence: string, notebook: OverviewProposal['notebook']): ReactNode => {
    if (!notebook) return sentence
    const [before, after = ''] = sentence.split(SLOT)
    const hue = notebook.id ? getNotebookHue({ id: notebook.id, color: notebook.color }) : null
    return (
      <>
        {before}
        <span className="whitespace-nowrap">
          <span
            aria-hidden
            className={cn(
              'me-1.5 inline-block size-2 rounded-[3px] align-[0.12em]',
              !hue && 'border border-muted-foreground',
            )}
            style={hue ? { background: hue.solid } : undefined}
          />
          {notebook.name}
        </span>
        {notebook.isNew && (
          <span className="text-muted-foreground"> ({t('agents.triage.newNotebook')})</span>
        )}
        {after}
      </>
    )
  }

  const describe = (p: OverviewProposal): { sentence: ReactNode; extra: string | null } => {
    const raw = p.noteTitle?.trim() || p.noteExcerpt.slice(0, 60).trim()
    const note = raw || t('notes.untitled')
    const labels = p.labels.length ? listOf(p.labels.map(quoted)) : null
    if (p.notebook) {
      const sentence = labels
        ? t('appViews.agents.proposalMoveLabels', { note, notebook: SLOT, labels })
        : t('appViews.agents.proposalMove', { note, notebook: SLOT })
      return {
        sentence: withNotebook(sentence, p.notebook),
        extra: p.title ? `${t('agents.triage.newTitle')} ${quoted(p.title)}` : null,
      }
    }
    if (p.title) {
      return {
        sentence: t('appViews.agents.proposalRename', { note, title: p.title }),
        extra: labels ? t('appViews.agents.proposalLabelsLine', { labels }) : null,
      }
    }
    return {
      sentence: t('appViews.agents.proposalLabels', { note, labels: labels ?? '' }),
      extra: null,
    }
  }

  return (
    <section
      id={id}
      aria-labelledby="agents-to-validate"
      className="flex scroll-mt-6 flex-col gap-3"
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="agents-to-validate" className="text-[15px] font-semibold text-foreground">
          {t('appViews.agents.toValidate')}
          <span className="font-normal text-muted-foreground tabular-nums">
            {' '}
            · {list.length.toLocaleString(locale)}
          </span>
        </h2>
        {list.length > 1 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void acceptAll()}
            disabled={busyAll || !!busyId}
            className="-me-2.5 text-muted-foreground"
          >
            {busyAll && <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden />}
            {t('agents.triage.acceptAll', { count: list.length })}
          </Button>
        )}
      </div>

      <ul className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {visible.map((p, i) => {
          const { sentence, extra } = describe(p)
          const hue = p.agent ? hueOf(p.agent.id, p.agent.notebookId, p.agent.notebookColor) : null
          const busy = busyId === p.id || busyAll
          return (
            <li
              key={p.id}
              className={cn(
                'flex flex-col gap-3 rounded-[16px] border border-border bg-card p-[18px]',
                i === 0 && 'shadow-warm',
              )}
            >
              <p className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                {hue && (
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-[3px]"
                    style={{ background: hue.solid }}
                  />
                )}
                <span className="truncate">
                  {p.agent ? `${resolveStoredLabel(t, p.agent.name)} · ` : ''}
                  {mounted ? formatMoment(p.createdAt, language) : ''}
                </span>
              </p>
              <p className="font-serif text-[19px] leading-[1.4] text-foreground">{sentence}</p>
              {extra && <p className="-mt-1.5 text-[13px] text-muted-foreground">{extra}</p>}
              {p.reason && (
                <p className="-mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
                  {p.reason}
                </p>
              )}
              <div className="mt-auto flex items-center gap-2 pt-0.5">
                <Button
                  type="button"
                  variant="ink"
                  onClick={() => void decide(p, true)}
                  disabled={busy}
                  className="h-[34px] px-3.5"
                >
                  {busyId === p.id && (
                    <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden />
                  )}
                  {t('agents.triage.accept')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => void decide(p, false)}
                  disabled={busy}
                  className="h-[34px] rounded-full px-3 text-muted-foreground"
                >
                  {t('agents.triage.reject')}
                </Button>
              </div>
            </li>
          )
        })}
      </ul>

      {list.length > PREVIEW && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setShowAll((v) => !v)}
          className="-ms-2.5 self-start text-muted-foreground"
        >
          {showAll ? (
            t('agents.templates.showLess')
          ) : (
            <Fragment>
              {t('agents.templates.seeAll')}{' '}
              <span className="tabular-nums">{list.length - PREVIEW}</span>
            </Fragment>
          )}
        </Button>
      )}
    </section>
  )
}
