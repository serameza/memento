'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check, FolderPlus, FolderOpen, Loader2, Sparkles, Tag, Type, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useLanguage } from '@/lib/i18n'
import { usePlural } from '@/lib/i18n/use-plural'
import { useNotebooks } from '@/context/notebooks-context'
import {
  acceptAllInboxProposals,
  decideInboxProposal,
  getInboxProposalCount,
  getInboxProposals,
} from '@/app/actions/agent-proposals'
import type { PendingProposal } from '@/lib/agents/proposals'

/**
 * Inbox banner + review dialog for the sorting agent's proposals. Nothing is applied until the
 * user accepts; each accepted change keeps a history snapshot on the note.
 */
export function InboxTriageReview({
  onApplied,
  refreshKey,
}: {
  onApplied: () => void
  refreshKey?: number
}) {
  const { t } = useLanguage()
  const tp = usePlural()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { refreshNotebooks } = useNotebooks()
  const [count, setCount] = useState(0)
  const [open, setOpen] = useState(false)
  const [proposals, setProposals] = useState<PendingProposal[] | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [busyAll, setBusyAll] = useState(false)

  const loadCount = useCallback(() => {
    getInboxProposalCount()
      .then(setCount)
      .catch(() => setCount(0))
  }, [])

  useEffect(() => {
    loadCount()
  }, [loadCount, refreshKey])

  const openReview = useCallback(async () => {
    setOpen(true)
    setProposals(null)
    try {
      setProposals(await getInboxProposals())
    } catch {
      setProposals([])
      toast.error(t('agents.triage.loadError'))
    }
  }, [t])

  // Notification link (/home?forceList=1&triage=1) opens the review directly.
  useEffect(() => {
    if (searchParams.get('triage') !== '1') return
    void openReview()
    const params = new URLSearchParams(searchParams.toString())
    params.delete('triage')
    router.replace(params.size ? `/home?${params}` : '/home', { scroll: false })
  }, [searchParams, router, openReview])

  const afterChange = useCallback(
    (applied: boolean) => {
      loadCount()
      if (applied) {
        onApplied()
        void refreshNotebooks()
      }
    },
    [loadCount, onApplied, refreshNotebooks],
  )

  const decide = async (proposal: PendingProposal, accept: boolean) => {
    setBusyId(proposal.id)
    try {
      const outcome = await decideInboxProposal(proposal.id, accept)
      setProposals((list) => list?.filter((p) => p.id !== proposal.id) ?? null)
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
      setProposals([])
      setOpen(false)
      afterChange(accepted > 0)
    } catch {
      toast.error(t('agents.triage.error'))
    } finally {
      setBusyAll(false)
    }
  }

  return (
    <>
      {count > 0 && (
        <button
          type="button"
          onClick={() => void openReview()}
          className="flex min-h-10 w-full items-center gap-3 rounded-lg bg-ai-soft px-3.5 py-2 text-start text-[13px] text-foreground transition-colors duration-150 hover:bg-ai-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-ai" aria-hidden />
          <span className="flex-1">{tp('agents.triage.banner', count)}</span>
          <span className="font-medium text-ai">{t('agents.triage.review')}</span>
        </button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('agents.triage.title')}</DialogTitle>
            <DialogDescription>{t('agents.triage.description')}</DialogDescription>
          </DialogHeader>

          {proposals === null ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : proposals.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t('agents.triage.empty')}
            </p>
          ) : (
            <ul className="space-y-3 py-2">
              {proposals.map((proposal) => (
                <li key={proposal.id} className="rounded-lg border border-border p-3">
                  <p className="font-medium text-foreground">
                    {proposal.noteTitle || proposal.noteExcerpt || t('notes.untitled')}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
                    {proposal.notebook && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5">
                        {proposal.notebook.isNew ? (
                          <FolderPlus className="h-3.5 w-3.5" aria-hidden />
                        ) : (
                          <FolderOpen className="h-3.5 w-3.5" aria-hidden />
                        )}
                        {proposal.notebook.name}
                        {proposal.notebook.isNew && (
                          <span className="text-muted-foreground">
                            · {t('agents.triage.newNotebook')}
                          </span>
                        )}
                      </span>
                    )}
                    {proposal.labels.map((label) => (
                      <span
                        key={label}
                        className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-muted-foreground"
                      >
                        <Tag className="h-3 w-3" aria-hidden />
                        {label}
                      </span>
                    ))}
                  </div>
                  {proposal.title && (
                    <p className="mt-2 flex items-center gap-1 text-[13px] text-foreground">
                      <Type className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span className="text-muted-foreground">
                        {t('agents.triage.newTitle')}
                      </span>{' '}
                      {proposal.title}
                    </p>
                  )}
                  {proposal.reason && (
                    <p className="mt-1 text-[13px] text-muted-foreground">{proposal.reason}</p>
                  )}
                  <div className="mt-3 flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => void decide(proposal, true)}
                      disabled={busyId === proposal.id || busyAll}
                    >
                      <Check className="mr-1 h-4 w-4" aria-hidden />
                      {t('agents.triage.accept')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void decide(proposal, false)}
                      disabled={busyId === proposal.id || busyAll}
                    >
                      <X className="mr-1 h-4 w-4" aria-hidden />
                      {t('agents.triage.reject')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {proposals && proposals.length > 1 && (
            <DialogFooter>
              <Button onClick={() => void acceptAll()} disabled={busyAll || !!busyId}>
                {busyAll && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                {t('agents.triage.acceptAll', { count: proposals.length })}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
