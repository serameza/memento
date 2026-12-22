'use client'

import { useState } from 'react'
import { Sparkles, Tag, AlertTriangle, Check } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { WizardShell, WizardWaiting } from '@/components/wizard/wizard-shell'
import { toast } from 'sonner'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { aiErrorMessage } from '@/lib/ai/ai-error-message'

interface SuggestedTag {
  name: string
  noteIds: string[]
}
interface Duplicate {
  note1Id: string
  note1Title: string
  note2Id: string
  note2Title: string
  reason: string
}
interface Category {
  name: string
  noteIds: string[]
  noteTitles: string[]
}
interface OrgResult {
  suggestedTags: SuggestedTag[]
  duplicates: Duplicate[]
  categories: Category[]
  summary: string
}

export function NotebookOrganizerDialog({
  notebookId,
  notebookName,
  onClose,
}: {
  notebookId: string
  notebookName: string
  onClose: () => void
}) {
  const { t } = useLanguage()
  const { requestAiConsent } = useAiConsent()
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<OrgResult | null>(null)
  const [appliedTags, setAppliedTags] = useState<Set<string>>(new Set())

  const handleAnalyze = async () => {
    if (!(await requestAiConsent())) return
    setLoading(true)
    try {
      const res = await fetch('/api/ai/organize-notebook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notebookId }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(aiErrorMessage(data, t))
      } else {
        setResult(data)
      }
    } catch {
      toast.error(t('general.error'))
    } finally {
      setLoading(false)
    }
  }

  const applyTag = async (tagName: string, noteIds: string[]) => {
    try {
      const res = await fetch('/api/ai/organize-notebook', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'apply_tag', tagName, noteIds, notebookId }),
      })
      if (!res.ok) throw new Error('Failed')
      setAppliedTags((prev) => new Set(prev).add(tagName))
      toast.success(t('structuredViews.tagApplied'))
    } catch {
      toast.error(t('general.error'))
    }
  }

  const sectionTitle = 'mb-2 flex items-center gap-1.5 text-[13px] font-medium text-foreground'

  return (
    <WizardShell
      kicker={t('appViews.wizards.aiKicker')}
      kickerAi
      title={t('wizard.organizer')}
      notebook={{ id: notebookId, name: notebookName }}
      onClose={onClose}
      size="lg"
      titleId="notebook-organizer-title"
    >
      {!result && !loading && (
        <div className="space-y-6">
          <p className="font-serif text-[19px] leading-[1.45] text-body-ink">
            {t('wizard.organizerDesc')}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button variant="ai" onClick={handleAnalyze} className="h-[38px] px-4">
              <Sparkles className="size-3.5" aria-hidden />
              {t('wizard.analyze')}
            </Button>
          </div>
        </div>
      )}

      {loading && <WizardWaiting label={t('wizard.organizing')} />}

      {result && (
        <div className="space-y-7">
          {/* Written summary */}
          <p
            className="border-s-2 border-ai/40 ps-4 font-serif text-[19px] leading-[1.45] text-body-ink"
            dir="auto"
          >
            {result.summary}
          </p>

          {/* Suggested tags */}
          {result.suggestedTags.length > 0 && (
            <section>
              <h3 className={sectionTitle}>
                <Tag className="size-3.5 text-muted-foreground" aria-hidden />{' '}
                {t('wizard.suggestedTags')}
              </h3>
              <ul className="border-y border-border">
                {result.suggestedTags.map((tag, i) => {
                  const applied = appliedTags.has(tag.name)
                  return (
                    <li
                      key={i}
                      className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-b-0"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="truncate rounded-md bg-muted px-2 py-0.5 text-xs text-foreground"
                          dir="auto"
                        >
                          {tag.name}
                        </span>
                        <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                          {tag.noteIds.length} notes
                        </span>
                      </div>
                      <Button
                        variant={applied ? 'ghost' : 'outline'}
                        size="sm"
                        onClick={() => applyTag(tag.name, tag.noteIds)}
                        disabled={applied}
                        className={cn(
                          'h-7 shrink-0 rounded-full px-3',
                          applied ? 'text-success disabled:opacity-100' : 'bg-card',
                        )}
                      >
                        {applied ? (
                          <>
                            <Check className="size-3.5" aria-hidden /> {t('wizard.tagApplied')}
                          </>
                        ) : (
                          t('wizard.apply')
                        )}
                      </Button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          {/* Doublons probables */}
          {result.duplicates.length > 0 && (
            <section>
              <h3 className={sectionTitle}>
                <AlertTriangle className="size-3.5 text-warning" aria-hidden />{' '}
                {t('wizard.duplicates')}
              </h3>
              <ul className="border-y border-border">
                {result.duplicates.map((dup, i) => (
                  <li key={i} className="border-b border-border py-3 last:border-b-0">
                    <p
                      className="flex flex-wrap items-baseline gap-x-2 font-serif text-[17px] leading-[1.3] text-foreground"
                      dir="auto"
                    >
                      <span>{dup.note1Title}</span>
                      <span className="font-sans text-sm text-muted-foreground" aria-hidden>
                        ≈
                      </span>
                      <span>{dup.note2Title}</span>
                    </p>
                    <p className="mt-1 text-[13px] leading-[1.5] text-muted-foreground" dir="auto">
                      {dup.reason}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {result.suggestedTags.length === 0 && result.duplicates.length === 0 && (
            <p className="py-4 font-serif text-lg text-muted-foreground">
              {t('wizard.noSuggestions')}
            </p>
          )}
        </div>
      )}
    </WizardShell>
  )
}
