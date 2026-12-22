'use client'

import { useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { SuggestionItem } from '@/app/(main)/agents/actions'
import { plural, typeLabel } from '@/components/agents/agent-format'

/**
 * AI pill of the header. Suggestions are prepared in the background from the themes of the
 * user's notes (agent-suggestion service); this button only shows them, it never generates.
 * Accepting creates the agent and starts its first run (an explicit click).
 */
export function AgentSuggestions({
  suggestions,
  onChanged,
}: {
  suggestions: SuggestionItem[]
  onChanged: () => void
}) {
  const { t, language } = useLanguage()
  const [open, setOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [done, setDone] = useState<Set<string>>(new Set())

  const list = suggestions.filter((s) => !done.has(s.id))
  if (list.length === 0) return null

  const act = async (id: string, action: 'accept' | 'dismiss') => {
    setBusyId(id)
    try {
      const res = await fetch(`/api/agents/suggestions/${id}/${action}`, { method: 'POST' })
      if (!res.ok) throw new Error()
      setDone((prev) => new Set(prev).add(id))
      if (action === 'accept') toast.success(t('homeDashboard.agentCreated'))
      onChanged()
      if (list.length <= 1) setOpen(false)
    } catch {
      toast.error(action === 'accept' ? t('homeDashboard.agentFailed') : t('agents.triage.error'))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <Button type="button" variant="ai" onClick={() => setOpen(true)} className="h-9 px-3.5">
        <Sparkles className="size-3.5" aria-hidden />
        {plural(t, language, 'appViews.agents.suggestionsButton', list.length)}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader className="text-start">
            <DialogTitle className="font-serif text-2xl font-normal">
              {t('appViews.agents.suggestionsTitle')}
            </DialogTitle>
            <DialogDescription>{t('appViews.agents.suggestionsDescription')}</DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-3">
            {list.map((s) => (
              <li key={s.id} className="flex flex-col gap-2 rounded-[14px] bg-surface-subtle p-4">
                <p className="font-serif text-[19px] leading-[1.25] text-foreground">{s.topic}</p>
                <p className="font-mono text-xs text-muted-foreground">
                  {typeLabel(t, s.suggestedType)} ·{' '}
                  {t(`agents.frequencies.${s.suggestedFrequency}`)}
                </p>
                <p className="text-[13px] leading-relaxed text-body-ink">{s.reason}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ink"
                    onClick={() => void act(s.id, 'accept')}
                    disabled={!!busyId}
                    className="h-[34px] px-3.5"
                  >
                    {busyId === s.id && (
                      <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden />
                    )}
                    {t('appViews.agents.suggestionAccept')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => void act(s.id, 'dismiss')}
                    disabled={!!busyId}
                    className="h-[34px] rounded-full px-3 text-muted-foreground"
                  >
                    {t('agents.triage.reject')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  )
}
