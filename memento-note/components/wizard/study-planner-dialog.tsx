'use client'

import { useState } from 'react'
import { Sparkles, CheckCircle2 } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  WizardShell,
  WizardWaiting,
  wizardFieldClass,
  wizardLabelClass,
} from '@/components/wizard/wizard-shell'
import { toast } from 'sonner'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { aiErrorMessage } from '@/lib/ai/ai-error-message'

interface StudyDay {
  date: string
  noteIds: string[]
  noteTitles: string[]
  activity: string
}

export function StudyPlannerDialog({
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
  const [examDate, setExamDate] = useState('')
  const [loading, setLoading] = useState(false)
  const [plan, setPlan] = useState<{
    days: StudyDay[]
    totalDays: number
    remindersSet?: number
    remindersSkipped?: number
  } | null>(null)

  const handleGenerate = async () => {
    if (!examDate) return
    if (!(await requestAiConsent())) return
    setLoading(true)
    try {
      const res = await fetch('/api/ai/study-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notebookId, examDate }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(aiErrorMessage(data, t))
      } else {
        setPlan(data)
        toast.success(t('wizard.studyPlanCreated'))
      }
    } catch {
      toast.error(t('general.error'))
    } finally {
      setLoading(false)
    }
  }

  const today = new Date().toISOString().slice(0, 10)

  return (
    <WizardShell
      kicker={t('appViews.wizards.aiKicker')}
      kickerAi
      title={t('wizard.studyPlanner')}
      notebook={{ id: notebookId, name: notebookName }}
      onClose={onClose}
      titleId="study-planner-title"
    >
      <div className="min-h-[260px]">
        {!plan && !loading && (
          <div className="space-y-6">
            <p className="font-serif text-[19px] leading-[1.45] text-body-ink">
              {t('wizard.studyPlannerDesc')}
            </p>
            <div>
              <label htmlFor="study-exam-date" className={wizardLabelClass}>
                {t('wizard.examDate')}
              </label>
              <input
                id="study-exam-date"
                type="date"
                value={examDate}
                min={today}
                onChange={(e) => setExamDate(e.target.value)}
                className={cn(wizardFieldClass, 'font-mono tabular-nums')}
              />
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button
                variant="ai"
                onClick={handleGenerate}
                disabled={!examDate}
                className="h-[38px] px-4"
              >
                <Sparkles className="size-3.5" aria-hidden />
                {t('wizard.generatePlan')}
              </Button>
              <p className="text-xs text-muted-foreground">{t('wizard.studyPlanKeepsReminders')}</p>
            </div>
          </div>
        )}

        {loading && <WizardWaiting label={t('wizard.studyPlanLoading')} />}

        {plan && (
          <div className="space-y-4">
            <p className="flex items-center gap-2 text-sm font-medium text-success">
              <CheckCircle2 className="size-4" aria-hidden />
              <span>
                <span className="font-mono tabular-nums">{plan.totalDays}</span>{' '}
                {t('wizard.daysPlanned')}
              </span>
            </p>
            <ol className="max-h-72 overflow-y-auto border-y border-border">
              {plan.days.map((day, i) => (
                <li
                  key={i}
                  className="flex items-start gap-4 border-b border-border py-3 last:border-b-0"
                >
                  <div className="w-12 shrink-0 text-center">
                    <div className="font-mono text-xs text-muted-foreground">
                      {new Date(day.date).toLocaleDateString(language, { weekday: 'short' })}
                    </div>
                    <div className="font-serif text-[26px] leading-none text-foreground">
                      {new Date(day.date).getDate()}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-[1.5] text-foreground" dir="auto">
                      {day.activity}
                    </p>
                    {day.noteTitles.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {day.noteTitles.map((title, j) => (
                          <span
                            key={j}
                            className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                            dir="auto"
                          >
                            {title.length > 30 ? title.slice(0, 30) + '…' : title}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            <p className="font-serif text-[15px] italic text-body-ink">
              {t('wizard.studyPlanRemindersSet', { count: plan.remindersSet ?? 0 })}
            </p>
            {(plan.remindersSkipped ?? 0) > 0 && (
              <p className="text-xs text-muted-foreground">
                {t('wizard.studyPlanRemindersSkipped', { count: plan.remindersSkipped ?? 0 })}
              </p>
            )}
          </div>
        )}
      </div>
    </WizardShell>
  )
}
