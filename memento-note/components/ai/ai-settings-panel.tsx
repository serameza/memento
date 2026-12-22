'use client'

import { useState } from 'react'
import { updateAISettings } from '@/app/actions/ai-settings'
import { DemoModeToggle } from '@/components/demo-mode-toggle'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { Switch } from '@/components/ui/switch'
import { SettingsGroup, SettingsRow } from '@/components/settings/settings-rows'
import { segmentedTrackClass, segmentClass } from '@/components/view-header'
import { cn } from '@/lib/utils'

interface AISettingsPanelProps {
  /** "Demo mode" is a test setting: shown to administrators only. */
  isAdmin?: boolean
  initialSettings: {
    titleSuggestions: boolean
    semanticSearch: boolean
    paragraphRefactor: boolean
    memoryEcho: boolean
    memoryEchoFrequency: 'daily' | 'weekly' | 'custom'
    aiProvider: 'auto' | 'openai' | 'ollama'
    preferredLanguage:
      | 'auto'
      | 'en'
      | 'fr'
      | 'es'
      | 'de'
      | 'fa'
      | 'it'
      | 'pt'
      | 'ru'
      | 'zh'
      | 'ja'
      | 'ko'
      | 'ar'
      | 'hi'
      | 'nl'
      | 'pl'
    demoMode: boolean
    languageDetection: boolean
    autoLabeling: boolean
    noteHistory: boolean
    noteHistoryMode: 'manual' | 'auto'
    svgComplexity?: 'simple' | 'illustrated' | 'rich'
  }
}

export function AISettingsPanel({ initialSettings, isAdmin = false }: AISettingsPanelProps) {
  const [settings, setSettings] = useState(initialSettings)
  const [isPending, setIsPending] = useState(false)
  const { t } = useLanguage()

  const handleToggle = async (feature: string, value: boolean) => {
    setSettings((prev) => ({ ...prev, [feature]: value }))
    try {
      setIsPending(true)
      await updateAISettings({ [feature]: value })
      toast.success(t('aiSettings.saved'))
    } catch {
      toast.error(t('aiSettings.error'))
      setSettings(initialSettings)
    } finally {
      setIsPending(false)
    }
  }

  const handleFrequencyChange = async (value: 'daily' | 'weekly' | 'custom') => {
    setSettings((prev) => ({ ...prev, memoryEchoFrequency: value }))
    try {
      setIsPending(true)
      await updateAISettings({ memoryEchoFrequency: value })
      toast.success(t('aiSettings.saved'))
    } catch {
      toast.error(t('aiSettings.error'))
      setSettings(initialSettings)
    } finally {
      setIsPending(false)
    }
  }

  const handleHistoryModeChange = async (value: 'manual' | 'auto') => {
    setSettings((prev) => ({ ...prev, noteHistoryMode: value }))
    try {
      setIsPending(true)
      await updateAISettings({ noteHistoryMode: value })
      toast.success(t('settings.settingsSaved'))
    } catch {
      toast.error(t('aiSettings.error'))
      setSettings(initialSettings)
    } finally {
      setIsPending(false)
    }
  }

  const handleSvgComplexityChange = async (value: 'simple' | 'illustrated' | 'rich') => {
    setSettings((prev) => ({ ...prev, svgComplexity: value }))
    try {
      setIsPending(true)
      await updateAISettings({ svgComplexity: value })
      toast.success(t('aiSettings.saved'))
    } catch {
      toast.error(t('aiSettings.error'))
      setSettings(initialSettings)
    } finally {
      setIsPending(false)
    }
  }

  const handleDemoModeToggle = async (enabled: boolean) => {
    setSettings((prev) => ({ ...prev, demoMode: enabled }))
    try {
      setIsPending(true)
      await updateAISettings({ demoMode: enabled })
    } catch {
      toast.error(t('aiSettings.error'))
      setSettings(initialSettings)
      throw new Error()
    } finally {
      setIsPending(false)
    }
  }

  const features = [
    {
      key: 'titleSuggestions',
      name: t('aiSettings.titleSuggestions'),
      description: t('aiSettings.titleSuggestionsDesc'),
      value: settings.titleSuggestions,
    },
    {
      key: 'paragraphRefactor',
      name: t('aiSettings.aiNote'),
      description: t('aiSettings.aiNoteDesc'),
      value: settings.paragraphRefactor,
    },
    {
      key: 'memoryEcho',
      name: t('aiSettings.memoryEchoName'),
      description: t('aiSettings.memoryEchoDesc'),
      value: settings.memoryEcho,
    },
    {
      key: 'languageDetection',
      name: t('aiSettings.languageDetection'),
      description: t('aiSettings.languageDetectionDesc'),
      value: settings.languageDetection ?? true,
    },
    {
      key: 'autoLabeling',
      name: t('aiSettings.autoLabeling'),
      description: t('aiSettings.autoLabelingDesc'),
      value: settings.autoLabeling ?? true,
    },
    {
      key: 'noteHistory',
      name: t('aiSettings.noteHistory'),
      description: t('aiSettings.noteHistoryDesc'),
      value: settings.noteHistory ?? false,
    },
  ]

  const svgOptions = [
    {
      value: 'simple' as const,
      label: t('aiSettings.svgComplexitySimple'),
      desc: t('aiSettings.svgComplexitySimpleDesc'),
    },
    {
      value: 'illustrated' as const,
      label: t('aiSettings.svgComplexityIllustrated'),
      desc: t('aiSettings.svgComplexityIllustratedDesc'),
    },
    {
      value: 'rich' as const,
      label: t('aiSettings.svgComplexityRich'),
      desc: t('aiSettings.svgComplexityRichDesc'),
    },
  ]
  const activeSvg = settings.svgComplexity ?? 'simple'
  const historyMode = settings.noteHistoryMode ?? 'manual'

  return (
    <div className="space-y-12">
      <SettingsGroup
        title={t('aiSettings.features')}
        description={t('appViews.settings.ai.featuresDesc')}
        actions={
          isPending ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
              {t('aiSettings.saving')}
            </span>
          ) : null
        }
      >
        {features.map(({ key, name, description, value }) => (
          <SettingsRow
            key={key}
            label={name}
            description={description}
            htmlFor={`ai-feature-${key}`}
            control={
              <Switch
                id={`ai-feature-${key}`}
                checked={value}
                onCheckedChange={() => handleToggle(key, !value)}
              />
            }
          >
            {key === 'memoryEcho' && settings.memoryEcho && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-[13px] text-muted-foreground">
                  {t('aiSettings.frequency')}
                </span>
                <div
                  role="radiogroup"
                  aria-label={t('aiSettings.frequency')}
                  className={segmentedTrackClass}
                >
                  {(['daily', 'weekly'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={settings.memoryEchoFrequency === opt}
                      onClick={() => handleFrequencyChange(opt)}
                      className={segmentClass(settings.memoryEchoFrequency === opt)}
                    >
                      {opt === 'daily'
                        ? t('aiSettings.frequencyDaily')
                        : t('aiSettings.frequencyWeekly')}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {key === 'noteHistory' && settings.noteHistory && (
              <div className="mt-3 space-y-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-[13px] text-muted-foreground">
                    {t('notes.historyMode')}
                  </span>
                  <div
                    role="radiogroup"
                    aria-label={t('notes.historyMode')}
                    className={segmentedTrackClass}
                  >
                    {[
                      { value: 'manual' as const, label: t('notes.historyModeManual') },
                      { value: 'auto' as const, label: t('notes.historyModeAuto') },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={historyMode === opt.value}
                        onClick={() => handleHistoryModeChange(opt.value)}
                        className={segmentClass(historyMode === opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {historyMode === 'manual'
                    ? t('notes.historyModeManualDesc')
                    : t('notes.historyModeAutoDesc')}
                </p>
              </div>
            )}
          </SettingsRow>
        ))}
      </SettingsGroup>

      <SettingsGroup
        title={t('aiSettings.svgComplexity')}
        description={t('aiSettings.svgComplexityDesc')}
      >
        <div role="radiogroup" aria-label={t('aiSettings.svgComplexity')}>
          {svgOptions.map((opt) => {
            const isActive = activeSvg === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => handleSvgComplexityChange(opt.value)}
                className="flex w-full items-center gap-3 border-b border-border py-3.5 text-start last:border-b-0 transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <span
                  aria-hidden
                  className={cn(
                    'flex size-4 shrink-0 items-center justify-center rounded-full border',
                    isActive ? 'border-primary' : 'border-input/60',
                  )}
                >
                  {isActive && <span className="size-2 rounded-full bg-primary" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground">{opt.label}</span>
                  <span className="block text-[13px] text-muted-foreground">{opt.desc}</span>
                </span>
              </button>
            )
          })}
        </div>
      </SettingsGroup>

      {isAdmin && <DemoModeToggle demoMode={settings.demoMode} onToggle={handleDemoModeToggle} />}
    </div>
  )
}
