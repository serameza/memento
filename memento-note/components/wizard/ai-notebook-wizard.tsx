'use client'

import { useState, useRef } from 'react'
import {
  GraduationCap,
  BookOpen,
  Wrench,
  Sparkles,
  Loader2,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { markAiCreatedNotebook } from '@/lib/ai-created-highlight'
import { Button } from '@/components/ui/button'
import { GeneratedCover, NotebookTile } from '@/components/generated-cover'
import { NOTEBOOK_HUES, getNotebookHue } from '@/lib/theme/notebook-colors'
import { useNotebooks } from '@/context/notebooks-context'
import { segmentedTrackClass, segmentClass } from '@/components/view-header'
import {
  WizardShell,
  WizardWaiting,
  wizardFieldClass,
  wizardLabelClass,
} from '@/components/wizard/wizard-shell'

type WizardProfile = 'student' | 'teacher' | 'engineer'

interface ProfileOption {
  id: WizardProfile
  icon: typeof GraduationCap
  titleKey: string
  descKey: string
  placeholderKey: string
}

const PROFILES: ProfileOption[] = [
  {
    id: 'student',
    icon: GraduationCap,
    titleKey: 'wizard.profileStudent',
    descKey: 'wizard.profileStudentDesc',
    placeholderKey: 'wizard.topicStudentPlaceholder',
  },
  {
    id: 'teacher',
    icon: BookOpen,
    titleKey: 'wizard.profileTeacher',
    descKey: 'wizard.profileTeacherDesc',
    placeholderKey: 'wizard.topicTeacherPlaceholder',
  },
  {
    id: 'engineer',
    icon: Wrench,
    titleKey: 'wizard.profileEngineer',
    descKey: 'wizard.profileEngineerDesc',
    placeholderKey: 'wizard.topicEngineerPlaceholder',
  },
]

const LEVELS = [
  'wizard.levelBeginner',
  'wizard.levelIntermediate',
  'wizard.levelAdvanced',
  'wizard.levelExpert',
]

export function AiNotebookWizard({
  onClose,
  onComplete,
}: {
  onClose: () => void
  onComplete: (notebookId: string) => void | Promise<void>
}) {
  const { t, language } = useLanguage()
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [profile, setProfile] = useState<WizardProfile | null>(null)
  const [topic, setTopic] = useState('')
  const [level, setLevel] = useState(1)
  const [count, setCount] = useState(6)
  const [loading, setLoading] = useState(false)
  const [progressMsg, setProgressMsg] = useState('')
  const [success, setSuccess] = useState<{
    notebookId: string
    notebookName: string
    noteTitles: string[]
  } | null>(null)
  const [opening, setOpening] = useState(false)
  const completedRef = useRef(false)
  const { notebooks } = useNotebooks()

  const finishAndOpen = async (notebookId: string, notebookName: string) => {
    if (completedRef.current) return
    completedRef.current = true
    setOpening(true)
    try {
      markAiCreatedNotebook(notebookId)
      const toastMsg = t('wizard.createdToast').replace('{name}', notebookName)
      toast.success(toastMsg)
      await onComplete(notebookId)
    } catch (e: any) {
      completedRef.current = false
      setOpening(false)
      toast.error(e?.message || t('general.error'))
    }
  }

  const handleSubmit = async () => {
    if (!profile || !topic.trim()) return
    setLoading(true)
    setProgressMsg(t('wizard.progressGenerating'))
    try {
      setProgressMsg(t('wizard.progressCalling'))
      const res = await fetch('/api/ai/notebook-wizard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile,
          topic: topic.trim(),
          level: t(LEVELS[level]),
          count,
          language,
        }),
      })

      setProgressMsg(t('wizard.progressParsing'))
      const data = await res.json()

      if (!res.ok) {
        toast.error(data.errorKey ? t(data.errorKey) : data.error || t('general.error'))
        setLoading(false)
        return
      }

      const notebookId = data.notebookId as string
      const notebookName = (data.notebookName || topic) as string
      setSuccess({
        notebookId,
        notebookName,
        noteTitles: data.noteTitles || [],
      })
      setLoading(false)
      // Open right away: refreshes the sidebar and navigates
      void finishAndOpen(notebookId, notebookName)
    } catch (e: any) {
      toast.error(e.message || 'Erreur')
      setLoading(false)
    }
  }

  const selectedProfile = PROFILES.find((p) => p.id === profile)
  // One notebook hue per profile, for the generated thumbnails.
  const profileHue = (id: WizardProfile) =>
    NOTEBOOK_HUES[PROFILES.findIndex((p) => p.id === id) % NOTEBOOK_HUES.length]
  const createdNotebook = success ? notebooks.find((nb) => nb.id === success.notebookId) : undefined
  const createdHue = success ? getNotebookHue(createdNotebook ?? { id: success.notebookId }) : null

  const backButton = (to: 0 | 1) => (
    <Button
      variant="ghost"
      onClick={() => setStep(to)}
      className="h-[34px] rounded-full px-3 text-muted-foreground"
    >
      <ArrowLeft className="size-3.5 rtl:-scale-x-100" aria-hidden />
      {t('general.back')}
    </Button>
  )

  return (
    <WizardShell
      kicker={t('appViews.wizards.aiKicker')}
      kickerAi
      title={success ? t('wizard.created').replace(/\s*:\s*$/, '') : t('wizard.title')}
      onClose={onClose}
      size="lg"
      titleId="ai-notebook-wizard-title"
    >
      {/* Steps: thin bar and mono counter */}
      {!success && !loading && (
        <div className="mb-6 flex items-center gap-3">
          <div className="flex flex-1 gap-1.5" aria-hidden>
            {[0, 1, 2].map((s) => (
              <span
                key={s}
                className={cn(
                  'h-1 flex-1 rounded-full transition-colors duration-150',
                  s <= step ? 'bg-foreground' : 'bg-border',
                )}
              />
            ))}
          </div>
          <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
            {t('appViews.wizards.step', { current: step + 1, total: 3 })}
          </span>
        </div>
      )}

      <div className="min-h-[320px]">
        {success && createdHue ? (
          <div className="flex flex-col gap-5">
            {/* Cover of the new notebook, in its hue */}
            <div className="relative">
              <div className="h-[104px] overflow-hidden rounded-2xl bg-surface-subtle">
                <GeneratedCover seed={success.notebookId} hue={createdHue} />
              </div>
              <NotebookTile
                name={success.notebookName}
                hue={createdHue}
                size={56}
                className="absolute -bottom-5 start-5 border-4 border-card"
              />
            </div>
            <div className="pt-3">
              <p
                className="break-words font-serif text-[26px] leading-[1.15] tracking-[-0.015em] text-foreground [overflow-wrap:anywhere]"
                dir="auto"
              >
                {success.notebookName}
              </p>
              <p className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">
                {success.noteTitles.length} {t('wizard.notesCreated')}
              </p>
            </div>
            <ul className="max-h-48 overflow-y-auto border-t border-border">
              {success.noteTitles.map((title, i) => (
                <li
                  key={i}
                  className="flex items-center gap-2.5 border-b border-border py-2.5 last:border-b-0"
                >
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-[3px]"
                    style={{ background: createdHue.solid }}
                  />
                  <span className="truncate font-serif text-[17px] text-foreground" dir="auto">
                    {title}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-col items-start gap-2">
              <Button
                variant="ink"
                disabled={opening}
                onClick={() => void finishAndOpen(success.notebookId, success.notebookName)}
                className="h-[38px] px-4"
              >
                {opening && (
                  <Loader2
                    className="size-3.5 animate-spin motion-reduce:animate-none"
                    aria-hidden
                  />
                )}
                {opening ? t('wizard.openingNotebook') : t('wizard.openNotebook')}
                {!opening && <ArrowRight className="size-3.5 rtl:-scale-x-100" aria-hidden />}
              </Button>
              <p className="text-xs text-muted-foreground">{t('wizard.autoOpenHint')}</p>
            </div>
          </div>
        ) : loading ? (
          <WizardWaiting label={progressMsg}>
            <div className="flex flex-wrap justify-center gap-1.5">
              {['Toggle', 'Callout', 'Math', 'Colonnes', 'Sommaire', 'Link Preview'].map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                >
                  {tag}
                </span>
              ))}
            </div>
          </WizardWaiting>
        ) : step === 0 ? (
          /* Step 1: profile */
          <div>
            <p className="mb-4 font-serif text-[19px] leading-[1.45] text-body-ink">
              {t('wizard.chooseProfile')}
            </p>
            <div className="space-y-2.5">
              {PROFILES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setProfile(p.id)
                    setStep(1)
                  }}
                  className="group flex w-full items-center gap-4 rounded-[14px] border border-border bg-card p-3.5 text-start transition-[border-color,box-shadow] duration-150 hover:border-foreground/15 hover:shadow-warm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                >
                  <span className="size-12 shrink-0 overflow-hidden rounded-[10px]">
                    <GeneratedCover square seed={`profile:${p.id}`} hue={profileHue(p.id)} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-foreground">
                      {t(p.titleKey)}
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-[1.5] text-muted-foreground">
                      {t(p.descKey)}
                    </span>
                  </span>
                  <ArrowRight
                    className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5 motion-reduce:transition-none"
                    aria-hidden
                  />
                </button>
              ))}
            </div>
          </div>
        ) : step === 1 ? (
          /* Step 2: topic and options */
          <div className="space-y-6">
            <div>
              <label htmlFor="ai-wizard-topic" className={wizardLabelClass}>
                {t('wizard.topic')}
              </label>
              <input
                id="ai-wizard-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && topic.trim()) {
                    setStep(2)
                  }
                }}
                placeholder={selectedProfile ? t(selectedProfile.placeholderKey) : ''}
                autoFocus
                dir="auto"
                className={cn(wizardFieldClass, 'h-12 font-serif text-[18px]')}
              />
            </div>

            <div>
              <span className={wizardLabelClass}>{t('wizard.level')}</span>
              <div
                className={cn(segmentedTrackClass, 'flex w-full')}
                role="radiogroup"
                aria-label={t('wizard.level')}
              >
                {LEVELS.map((lvlKey, i) => (
                  <button
                    key={lvlKey}
                    type="button"
                    role="radio"
                    aria-checked={level === i}
                    onClick={() => setLevel(i)}
                    className={cn(segmentClass(level === i), 'flex-1 justify-center px-1.5')}
                  >
                    {t(lvlKey)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="ai-wizard-count"
                className={cn(wizardLabelClass, 'flex items-baseline justify-between')}
              >
                <span>{t('wizard.noteCount')}</span>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {count}
                </span>
              </label>
              <input
                id="ai-wizard-count"
                type="range"
                min={3}
                max={12}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full accent-foreground"
              />
              <div className="mt-1 flex justify-between font-mono text-xs text-muted-foreground">
                <span>3</span>
                <span>12</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              {backButton(0)}
              <Button
                variant="ink"
                onClick={() => setStep(2)}
                disabled={!topic.trim()}
                className="h-[34px] px-4"
              >
                {t('general.continue')}
                <ArrowRight className="size-3.5 rtl:-scale-x-100" aria-hidden />
              </Button>
            </div>
          </div>
        ) : (
          /* Step 3: confirmation */
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              {selectedProfile && (
                <span className="size-12 shrink-0 overflow-hidden rounded-[10px]">
                  <GeneratedCover
                    square
                    seed={`profile:${selectedProfile.id}`}
                    hue={profileHue(selectedProfile.id)}
                  />
                </span>
              )}
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  {selectedProfile && t(selectedProfile.titleKey)}
                </p>
                <p
                  className="break-words font-serif text-[24px] leading-[1.15] text-foreground [overflow-wrap:anywhere]"
                  dir="auto"
                >
                  {topic}
                </p>
              </div>
            </div>
            <dl className="border-y border-border text-sm">
              <div className="flex justify-between gap-4 border-b border-border py-2.5">
                <dt className="text-muted-foreground">{t('wizard.level')}</dt>
                <dd className="font-medium text-foreground">{t(LEVELS[level])}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">{t('wizard.noteCount')}</dt>
                <dd className="font-mono text-[13px] tabular-nums text-foreground">
                  {count} {t('wizard.notes')}
                </dd>
              </div>
            </dl>

            <p className="rounded-xl border border-ai/15 bg-ai-soft px-4 py-3 text-[13px] leading-[1.55] text-ai">
              {t('wizard.confirmHint')}
            </p>

            <div className="flex items-center justify-between pt-1">
              {backButton(1)}
              <Button variant="ai" onClick={handleSubmit} className="h-[38px] px-4">
                <Sparkles className="size-3.5" aria-hidden />
                {t('wizard.generate')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </WizardShell>
  )
}
