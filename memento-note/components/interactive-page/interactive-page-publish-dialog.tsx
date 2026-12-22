'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Clapperboard,
  Globe,
  ListChecks,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  SquareStack,
  TriangleAlert,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { PageView } from '@/components/interactive-page/page-view'
import { fetchPageLabels, resolvePageLanguage } from '@/app/actions/interactive-page'
import {
  generateInteractivePagePlan,
  generateInteractivePageSection,
  type PagePlan,
} from '@/lib/ai/services/interactive-page-client.service'
import {
  finalizeInteractivePage,
  validateInteractivePage,
  type PageSection,
  type PageSpecV1,
} from '@/lib/interactive-page'
import { normalizeInteractivePageCandidate } from '@/lib/interactive-page/normalize'
import { EN_PAGE_LABELS, type PageLabels } from '@/lib/interactive-page/labels'
import { useLanguage } from '@/lib/i18n'
import { usePlural } from '@/lib/i18n/use-plural'
import { useAiConsent } from '@/components/legal/ai-consent-provider'

type Phase = 'idle' | 'generating' | 'preview' | 'publishing' | 'error'
type StepStatus = 'pending' | 'running' | 'done' | 'omitted'
type Step = { key: string; label: string; status: StepStatus }

function slugId(title: string): string {
  const s = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
  return s ? `page.${s}` : 'page.generated'
}

/**
 * Author flow: plan (1 LLM call) → every section in parallel (1 call each, each knows the whole
 * outline) → shape repair → validation → clean-up (dedupe, derivations, scenes) → real preview
 * → publish the exact page that was previewed.
 *
 * A section that fails is OMITTED (and refunded) — never replaced by filler text.
 */
export function InteractivePagePublishDialog({
  open,
  onOpenChange,
  noteId,
  content,
  language,
  onPublished,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  noteId: string
  content: string
  /** Interface language of the author — only the fallback: the page follows the language of the NOTE. */
  language: string
  onPublished: (slug: string) => void
}) {
  const { t } = useLanguage()
  const tp = usePlural()
  const { requestAiConsent } = useAiConsent()
  const [phase, setPhase] = useState<Phase>('idle')
  const [page, setPage] = useState<PageSpecV1 | null>(null)
  const [labels, setLabels] = useState<PageLabels>(EN_PAGE_LABELS)
  const [error, setError] = useState<string | null>(null)
  const [steps, setSteps] = useState<Step[]>([])
  const [elapsedSec, setElapsedSec] = useState(0)
  const [omitted, setOmitted] = useState(0)
  /** Incremented on close / new run: a stale run stops at its next await. */
  const runIdRef = useRef(0)

  const tooShort = useMemo(
    () =>
      content
        .replace(/<[^>]+>/g, ' ')
        .split(/\s+/)
        .filter(Boolean).length < 40,
    [content],
  )

  useEffect(() => {
    if (!open || phase !== 'generating') return
    const t0 = Date.now()
    setElapsedSec(0)
    const id = window.setInterval(() => setElapsedSec(Math.floor((Date.now() - t0) / 1000)), 500)
    return () => window.clearInterval(id)
  }, [open, phase])

  // Opening the dialog never calls the AI: generation starts on an explicit click.
  useEffect(() => {
    runIdRef.current += 1
    setPhase('idle')
    setPage(null)
    setError(null)
    setSteps([])
    setOmitted(0)
  }, [open])

  const patchStep = (key: string, status: StepStatus, label?: string) =>
    setSteps((all) =>
      all.map((s) => (s.key === key ? { ...s, status, ...(label ? { label } : {}) } : s)),
    )

  const fail = (message: string) => {
    setPhase('error')
    setError(message)
  }

  const startGeneration = async () => {
    if (phase === 'generating' || phase === 'publishing') return
    if (tooShort) return fail(t('richTextEditor.publishInteractivePageTooShort'))
    if (!(await requestAiConsent())) return

    const runId = ++runIdRef.current
    const isCancelled = () => runIdRef.current !== runId

    setPhase('generating')
    setError(null)
    setPage(null)
    setOmitted(0)
    setSteps([{ key: 'plan', label: t('interactivePageDialog.stepPlan'), status: 'running' }])

    // The page is written in the language of the NOTE.
    const lang = await resolvePageLanguage(content, language).catch(() => language)
    if (isCancelled()) return

    // 1. Plan
    const planResult = await generateInteractivePagePlan({ content, lang, noteId })
    if (isCancelled()) return
    if (!planResult.ok) {
      if (planResult.error === 'unsuitable_content') {
        return fail(planResult.reason || t('interactivePageDialog.unsuitable'))
      }
      return fail(t('richTextEditor.publishInteractivePageFailed'))
    }
    const plan: PagePlan = planResult.plan

    // 2. Sections — in parallel, each one knows the whole outline
    setSteps([
      { key: 'plan', label: t('interactivePageDialog.stepPlan'), status: 'done' },
      ...plan.sections.map((s, i) => ({
        key: `s${i + 1}`,
        label: s.title,
        status: 'running' as StepStatus,
      })),
    ])
    const results = await Promise.all(
      plan.sections.map(async (planSection, i) => {
        const sectionId = `s${i + 1}`
        const r = await generateInteractivePageSection({
          content,
          lang,
          noteId,
          pageTitle: plan.heroTitle,
          sectionId,
          section: planSection,
          outline: plan.sections,
          index: i,
        })
        if (isCancelled()) return null
        patchStep(sectionId, r.ok ? 'done' : 'omitted')
        return r.ok ? r.section : null
      }),
    )
    if (isCancelled()) return

    const sections = results.filter((s): s is PageSection => Boolean(s))
    const dropped = results.length - sections.length
    if (sections.length === 0) return fail(t('richTextEditor.publishInteractivePageFailed'))

    // 3. Assemble → repair shapes → validate → clean up → validate strictly
    const candidate = {
      schemaVersion: 1,
      id: slugId(plan.heroTitle),
      lang,
      hero: { title: plan.heroTitle, subtitle: plan.heroSubtitle ?? undefined },
      overview: { lead: plan.overviewLead, cards: plan.overviewCards ?? [] },
      sections,
    }
    const normalized = normalizeInteractivePageCandidate(candidate, lang)
    const checked = normalized ? validateInteractivePage(normalized) : null
    if (!checked?.ok) {
      console.warn(
        '[interactive-page] assembled page invalid',
        checked && 'issues' in checked
          ? JSON.stringify(checked.issues.slice(0, 6))
          : 'normalize failed',
      )
      return fail(t('richTextEditor.publishInteractivePageFailed'))
    }
    const cleaned = finalizeInteractivePage(checked.page).page
    const strict = validateInteractivePage(cleaned, { strict: true })
    if (!strict.ok) {
      console.warn(
        '[interactive-page] strict validation failed',
        JSON.stringify(strict.issues.slice(0, 6)),
      )
      return fail(t('richTextEditor.publishInteractivePageFailed'))
    }

    const pageLabels = await fetchPageLabels(lang).catch(() => EN_PAGE_LABELS)
    if (isCancelled()) return
    setLabels(pageLabels)
    setOmitted(dropped)
    setPage(strict.page)
    setPhase('preview')
  }

  const handlePublish = async () => {
    if (!page || phase === 'publishing') return
    setPhase('publishing')
    try {
      const res = await fetch('/api/notes/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          noteId,
          action: 'publish',
          mode: 'interactive-page',
          template: 'interactive-page',
          language: page.lang,
          pageSpec: page,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.reason || data.error || t('richTextEditor.publishInteractivePageFailed'))
        setPhase('preview')
        return
      }
      toast.success(t('richTextEditor.publishInteractivePageSuccess'))
      onPublished(data.slug)
      onOpenChange(false)
    } catch {
      toast.error(t('richTextEditor.publishInteractivePageFailed'))
      setPhase('preview')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] w-[min(1100px,96vw)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Clapperboard className="h-4 w-4 text-brand-accent" />
            {t('richTextEditor.publishInteractivePage')}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {phase === 'preview' || phase === 'publishing'
              ? t('richTextEditor.publishInteractivePagePreviewHint')
              : t('interactivePageDialog.subtitle')}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto bg-background">
          {phase === 'idle' ? (
            <div className="mx-auto flex max-w-xl flex-col items-center gap-5 px-6 py-14 text-center">
              {tooShort ? (
                <p className="text-sm text-destructive">
                  {t('richTextEditor.publishInteractivePageTooShort')}
                </p>
              ) : (
                <>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {t('interactivePageDialog.intro')}
                  </p>
                  <ul className="grid w-full grid-cols-1 gap-2 text-left text-sm sm:grid-cols-2">
                    {[
                      { icon: SlidersHorizontal, key: 'featSliders' },
                      { icon: Sparkles, key: 'featQuiz' },
                      { icon: SquareStack, key: 'featCards' },
                      { icon: ListChecks, key: 'featChecklist' },
                    ].map(({ icon: Icon, key }) => (
                      <li
                        key={key}
                        className="flex items-start gap-2.5 rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5"
                      >
                        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent" aria-hidden />
                        <span>{t(`interactivePageDialog.${key}`)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-col items-center gap-2">
                    <Button type="button" onClick={startGeneration} className="gap-2">
                      <Sparkles className="h-4 w-4" />
                      {t('richTextEditor.publishInteractivePageGenerate')}
                    </Button>
                  </div>
                </>
              )}
            </div>
          ) : null}

          {phase === 'generating' ? (
            <div className="mx-auto flex max-w-md flex-col gap-5 px-6 py-14">
              <ol className="space-y-3" aria-live="polite">
                {steps.map((s) => (
                  <li key={s.key} className="flex items-start gap-3 text-sm">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center">
                      {s.status === 'running' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-brand-accent" />
                      ) : s.status === 'done' ? (
                        <Check className="h-4 w-4 text-success" />
                      ) : s.status === 'omitted' ? (
                        <X className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <span className="h-2 w-2 rounded-full bg-muted-foreground/40" />
                      )}
                    </span>
                    <span
                      className={
                        s.status === 'omitted'
                          ? 'text-muted-foreground line-through'
                          : s.status === 'done'
                            ? 'text-muted-foreground'
                            : 'font-medium'
                      }
                    >
                      {s.label}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="text-xs tabular-nums text-muted-foreground">{elapsedSec}s</p>
            </div>
          ) : null}

          {phase === 'error' ? (
            <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-6 py-16 text-center text-sm">
              <TriangleAlert className="h-6 w-6 text-destructive" />
              <div>
                <p className="font-medium text-destructive">
                  {t('richTextEditor.publishInteractivePageFailed')}
                </p>
                <p className="mt-1.5 text-muted-foreground">{error}</p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPhase('idle')}
                className="gap-2"
              >
                <RefreshCw className="h-4 w-4" />
                {t('interactivePageDialog.retry')}
              </Button>
            </div>
          ) : null}

          {(phase === 'preview' || phase === 'publishing') && page ? (
            <div>
              {omitted > 0 ? (
                <div className="border-b border-border/60 bg-muted/30 px-5 py-2 text-xs text-muted-foreground">
                  {tp('interactivePageDialog.partial', omitted)}
                </div>
              ) : null}
              <PageView page={page} labels={labels} demoMode="interactive" />
            </div>
          ) : null}
        </div>

        <DialogFooter className="shrink-0 border-t border-border px-5 py-3 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={phase === 'publishing'}
          >
            {t('general.cancel')}
          </Button>
          <div className="flex items-center gap-2">
            {phase === 'preview' || phase === 'publishing' ? (
              <Button
                type="button"
                variant="outline"
                onClick={startGeneration}
                disabled={phase === 'publishing'}
                className="gap-2"
              >
                <RefreshCw className="h-4 w-4" />
                {t('interactivePageDialog.regenerate')}
              </Button>
            ) : null}
            <Button
              type="button"
              onClick={handlePublish}
              disabled={phase !== 'preview' || !page}
              className="gap-2"
            >
              {phase === 'publishing' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Globe className="h-4 w-4" />
              )}
              {t('richTextEditor.publishInteractivePageConfirm')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
