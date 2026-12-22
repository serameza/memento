'use client'

import { useState, useEffect, useRef } from 'react'
import { Check, Presentation, Sparkles } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { SLIDE_THEMES, SLIDE_THEME_IDS, type SlideThemeId } from '@/lib/slides/themes'
import { aiErrorMessage } from '@/lib/ai/ai-error-message'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { summarizeFixes, type FixSummaryLine } from '@/lib/slides/fixes'
import { Button } from '@/components/ui/button'
import { WizardShell, wizardFieldClass, wizardLabelClass } from '@/components/wizard/wizard-shell'

const PURPOSES = [
  { value: 'auto', key: 'ai.generate.purposeAuto' },
  { value: 'proposal', key: 'ai.generate.purposeProposal' },
  { value: 'workshop', key: 'ai.generate.purposeWorkshop' },
  { value: 'course', key: 'ai.generate.purposeCourse' },
  { value: 'summary', key: 'ai.generate.purposeSummary' },
  { value: 'project', key: 'ai.generate.purposeProject' },
  { value: 'board', key: 'ai.generate.purposeBoard' },
  { value: 'pitch', key: 'ai.generate.purposePitch' },
  { value: 'strategy', key: 'ai.generate.purposeStrategy' },
]

const SELECT = cn(wizardFieldClass, 'cursor-pointer')

const STATUS_KEYS = [
  'notebook.slidesStatus1',
  'notebook.slidesStatus2',
  'notebook.slidesStatus3',
  'notebook.slidesStatus4',
]

export function NotebookSlidesDialog({
  notebookId,
  notebookName,
  onClose,
}: {
  notebookId: string
  notebookName: string
  onClose: () => void
}) {
  const { t, language } = useLanguage()
  const { requestAiConsent } = useAiConsent()
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [theme, setTheme] = useState<'auto' | SlideThemeId>('auto')
  const [purpose, setPurpose] = useState('auto')
  const [slideCount, setSlideCount] = useState('auto')
  const lang = language === 'fr' ? 'fr' : 'en'
  const [progress, setProgress] = useState(0)
  // Set when the checks corrected the draft: the user reads what changed before opening the deck.
  const [done, setDone] = useState<{ canvasId: string; fixes: FixSummaryLine[] } | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval>>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  const handleGenerate = async () => {
    if (!(await requestAiConsent())) return
    setLoading(true)
    setProgress(0)

    let elapsed = 0
    timerRef.current = setInterval(() => {
      elapsed += 0.6
      setProgress(() => {
        const target = 85 * (1 - Math.exp(-elapsed / 15))
        return Math.min(target, 85)
      })
    }, 600)

    try {
      const res = await fetch('/api/ai/notebook-slides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notebookId,
          theme,
          purpose,
          slideCount: slideCount === 'auto' ? undefined : Number(slideCount),
          language: lang,
        }),
      })
      const data = await res.json()

      if (timerRef.current) clearInterval(timerRef.current)
      setProgress(100)

      if (!res.ok) {
        // The slides route localizes its own sentences; codes are mapped.
        toast.error(aiErrorMessage(data, t, { allowServerMessage: true }))
      } else if (data.success && data.canvasId) {
        toast.success(t('notebook.slidesReady'))
        const fixes = summarizeFixes(data.fixes)
        if (fixes.length) {
          setDone({ canvasId: data.canvasId, fixes })
        } else {
          setTimeout(() => {
            router.push(`/lab?canvas=${data.canvasId}`)
            onClose()
          }, 400)
        }
      } else {
        toast.error(aiErrorMessage(data, t, { allowServerMessage: true }))
      }
    } catch {
      if (timerRef.current) clearInterval(timerRef.current)
      toast.error(t('general.error'))
    } finally {
      setLoading(false)
    }
  }

  const statusIdx = Math.min(Math.floor(progress / 22), STATUS_KEYS.length - 1)

  return (
    <WizardShell
      kicker={t('appViews.wizards.aiKicker')}
      kickerAi
      title={t('notebook.slides')}
      notebook={{ id: notebookId, name: notebookName }}
      onClose={onClose}
      closeDisabled={loading}
      titleId="notebook-slides-title"
    >
      <div className="space-y-6">
        {!loading && done && (
          <>
            <p className="flex items-center gap-1.5 text-sm font-medium text-success">
              <Check className="size-4" aria-hidden /> {t('ai.presentationReadyBadge')}
            </p>
            <div>
              <p className={wizardLabelClass}>{t('slides.fixes.title')}</p>
              <ul className="list-disc space-y-1 ps-5 text-sm leading-[1.55] text-body-ink marker:text-muted-foreground">
                {done.fixes.map((f) => (
                  <li key={f.key}>{t(f.key, { count: f.count })}</li>
                ))}
              </ul>
            </div>
            <p className="text-[13px] text-muted-foreground">{t('slides.notesHint')}</p>
            <Button
              variant="ink"
              onClick={() => {
                router.push(`/lab?canvas=${done.canvasId}`)
                onClose()
              }}
              className="h-[38px] px-4"
            >
              <Presentation className="size-3.5" aria-hidden />
              {t('ai.viewSlidesButton')}
            </Button>
          </>
        )}

        {!loading && !done && (
          <>
            <p className="font-serif text-[19px] leading-[1.45] text-body-ink" dir="auto">
              {t('notebook.slidesDescription')}
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={wizardLabelClass}>{t('ai.generate.purpose')}</span>
                <select
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className={SELECT}
                >
                  {PURPOSES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {t(p.key)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className={wizardLabelClass}>{t('ai.generate.slideCount')}</span>
                <select
                  value={slideCount}
                  onChange={(e) => setSlideCount(e.target.value)}
                  className={SELECT}
                >
                  <option value="auto">{t('ai.generate.slideCountAuto')}</option>
                  {[6, 8, 10, 12].map((n) => (
                    <option key={n} value={String(n)}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div>
              <span className={wizardLabelClass}>{t('ai.generate.theme')}</span>
              <div
                className="flex flex-wrap gap-2"
                role="radiogroup"
                aria-label={t('ai.generate.theme')}
              >
                {(['auto', ...SLIDE_THEME_IDS] as const).map((id) => {
                  const th = id === 'auto' ? null : SLIDE_THEMES[id]
                  const active = theme === id
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setTheme(id)}
                      title={th ? th.hint[lang] : t('ai.generate.themeAutoHint')}
                      className={cn(
                        'flex h-9 items-center gap-2 rounded-full border ps-1.5 pe-3 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        active
                          ? 'border-foreground bg-background font-medium text-foreground'
                          : 'border-border text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span
                        className="flex size-6 items-end overflow-hidden rounded-full border border-border p-[3px]"
                        style={{
                          background: th
                            ? th.bg
                            : 'conic-gradient(#FAF8F3 0 25%, #16181D 0 50%, #F6F8FB 0 75%, #112019 0)',
                        }}
                        aria-hidden
                      >
                        {th && (
                          <span
                            className="h-1 w-full rounded-sm"
                            style={{ background: th.accent }}
                          />
                        )}
                      </span>
                      {th ? th.label[lang] : t('ai.generate.themeAutoShort')}
                    </button>
                  )
                })}
              </div>
            </div>

            <Button variant="ai" onClick={handleGenerate} className="h-[38px] px-4">
              <Sparkles className="size-3.5" aria-hidden />
              {t('notebook.slidesGenerate')}
            </Button>
          </>
        )}

        {loading && (
          <div className="space-y-5 py-6" aria-live="polite" aria-busy="true">
            <p className="font-serif text-lg italic text-body-ink">{t(STATUS_KEYS[statusIdx])}</p>
            <div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-ai transition-[width] duration-700 ease-out motion-reduce:transition-none"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <div className="flex flex-1 gap-1" aria-hidden>
                  {STATUS_KEYS.map((_, i) => (
                    <span
                      key={i}
                      className={cn(
                        'h-1 flex-1 rounded-full transition-colors duration-300',
                        i <= statusIdx ? 'bg-foreground' : 'bg-border',
                      )}
                    />
                  ))}
                </div>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {Math.round(progress)}%
                </span>
              </div>
            </div>
            <p className="text-[13px] text-muted-foreground">
              {t('notebook.slidesGeneratingHint')}
            </p>
          </div>
        )}
      </div>
    </WizardShell>
  )
}
