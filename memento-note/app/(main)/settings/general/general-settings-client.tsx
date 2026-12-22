'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useLanguage } from '@/lib/i18n'
import { SUPPORTED_LANGUAGES } from '@/lib/i18n/languages'
import { updateAISettings } from '@/app/actions/ai-settings'
import { toast } from 'sonner'
import { useRouter, useSearchParams } from 'next/navigation'
import { HelpCircle } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import {
  SettingsGroup,
  SettingsRow,
  SettingsSelect,
  SettingsPill,
} from '@/components/settings/settings-rows'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

interface GeneralSettingsClientProps {
  initialSettings: {
    preferredLanguage: string
    emailNotifications: boolean
    desktopNotifications: boolean
    autoSave: boolean
    showLabs: boolean
  }
}

export function GeneralSettingsClient({ initialSettings }: GeneralSettingsClientProps) {
  const { t, setLanguage: setContextLanguage } = useLanguage()
  const { hasAiConsent, revokeConsent, requestAiConsent } = useAiConsent()
  const router = useRouter()
  const searchParams = useSearchParams()
  const aiConsentSectionRef = useRef<HTMLDivElement>(null)
  const highlightAiConsent = searchParams?.get('highlight') === 'aiConsent'
  const [showConsentHighlight, setShowConsentHighlight] = useState(highlightAiConsent)

  useEffect(() => {
    if (highlightAiConsent && aiConsentSectionRef.current) {
      setShowConsentHighlight(true)
      aiConsentSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
      const timer = setTimeout(() => setShowConsentHighlight(false), 4000)
      return () => clearTimeout(timer)
    }
  }, [highlightAiConsent])

  const [language, setLanguage] = useState(initialSettings.preferredLanguage || 'auto')
  const [emailNotifications, setEmailNotifications] = useState(
    initialSettings.emailNotifications ?? false,
  )
  const [desktopNotifications, setDesktopNotifications] = useState(
    initialSettings.desktopNotifications ?? false,
  )
  const [autoSave, setAutoSave] = useState(initialSettings.autoSave ?? true)
  const [showLabs, setShowLabs] = useState(initialSettings.showLabs ?? false)

  const handleLanguageChange = async (value: string) => {
    setLanguage(value)
    await updateAISettings({ preferredLanguage: value as any })
    if (value === 'auto') {
      localStorage.removeItem('user-language')
      document.cookie = 'user-language=;path=/;max-age=0'
      toast.success(t('settings.languageAuto'))
    } else {
      localStorage.setItem('user-language', value)
      document.cookie = `user-language=${value};path=/;max-age=${60 * 60 * 24 * 365};samesite=lax`
      setContextLanguage(value as any)
      toast.success(t('profile.languageUpdateSuccess'))
    }
    setTimeout(() => router.refresh(), 300)
  }

  const handleEmailNotificationsChange = async (enabled: boolean) => {
    setEmailNotifications(enabled)
    await updateAISettings({ emailNotifications: enabled })
    toast.success(t('settings.settingsSaved'))
  }

  const handleDesktopNotificationsChange = async (enabled: boolean) => {
    setDesktopNotifications(enabled)
    await updateAISettings({ desktopNotifications: enabled })
    toast.success(t('settings.settingsSaved'))
  }

  const handleAutoSaveChange = async (enabled: boolean) => {
    setAutoSave(enabled)
    await updateAISettings({ autoSave: enabled })
    toast.success(t('settings.settingsSaved'))
  }

  const handleShowLabsChange = async (enabled: boolean) => {
    setShowLabs(enabled)
    await updateAISettings({ showLabs: enabled })
    toast.success(t('settings.settingsSaved'))
    router.refresh()
  }

  return (
    <div className="space-y-12">
      {highlightAiConsent && (
        <p className="rounded-2xl bg-ai-soft px-4 py-3 text-[13px] text-foreground sm:px-5">
          {t('consent.ai.settingsBanner')}
        </p>
      )}

      <SettingsGroup
        title={t('appViews.settings.preferencesGroup')}
        description={t('appViews.settings.preferencesDesc')}
      >
        <SettingsRow
          label={t('settings.language')}
          description={t('settings.selectLanguage')}
          htmlFor="settings-language"
          stack
          control={
            <SettingsSelect
              id="settings-language"
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
            >
              <option value="auto">{t('profile.autoDetect')}</option>
              {SUPPORTED_LANGUAGES.map((code) => (
                <option key={code} value={code}>
                  {t(`languages.${code}`)}
                </option>
              ))}
            </SettingsSelect>
          }
        />
        <ToggleRow
          id="settings-autosave"
          label={t('settings.autoSave')}
          description={t('settings.autoSaveDesc')}
          checked={autoSave}
          onChange={handleAutoSaveChange}
        />
        <ToggleRow
          id="settings-show-labs"
          label={t('settings.showLabs')}
          description={t('settings.showLabsDesc')}
          checked={showLabs}
          onChange={handleShowLabsChange}
        />
      </SettingsGroup>

      <SettingsGroup
        title={t('settings.notifications')}
        description={t('settings.notificationsDesc')}
      >
        <ToggleRow
          id="settings-email-notifications"
          label={t('settings.emailNotifications')}
          description={t('settings.emailNotificationsDesc')}
          checked={emailNotifications}
          onChange={handleEmailNotificationsChange}
        />
        <ToggleRow
          id="settings-desktop-notifications"
          label={t('settings.desktopNotifications')}
          description={t('settings.desktopNotificationsDesc')}
          checked={desktopNotifications}
          onChange={handleDesktopNotificationsChange}
        />
      </SettingsGroup>

      <SettingsGroup
        id="privacy"
        title={t('appViews.settings.privacyGroup')}
        description={t('appViews.settings.privacyDesc')}
      >
        <div
          ref={aiConsentSectionRef}
          className={cn(
            '-mx-2 rounded-xl px-2 transition-colors duration-500 motion-reduce:transition-none',
            showConsentHighlight && 'bg-ai-soft',
          )}
        >
          <SettingsRow
            label={
              <span className="inline-flex flex-wrap items-center gap-1.5">
                {t('consent.ai.revocationTitle')}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex rounded-sm text-faint-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label={t('consent.ai.helpAriaLabel')}
                    >
                      <HelpCircle className="size-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-sm text-balance leading-relaxed">
                    {t('consent.ai.helpTooltip')}
                  </TooltipContent>
                </Tooltip>
                <SettingsPill dot tone={hasAiConsent ? 'success' : 'neutral'}>
                  {hasAiConsent ? t('consent.ai.statusActive') : t('consent.ai.statusInactive')}
                </SettingsPill>
              </span>
            }
            description={t('consent.ai.revocationDescription')}
            stack
            control={
              hasAiConsent ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full px-3"
                  onClick={() => revokeConsent()}
                >
                  {t('consent.ai.revokeButton')}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ai"
                  size="sm"
                  className="rounded-full px-3"
                  onClick={() => requestAiConsent()}
                >
                  {t('consent.ai.grantButton')}
                </Button>
              )
            }
          >
            {!hasAiConsent && (
              <div className="mt-3 space-y-2 text-[13px] leading-relaxed text-muted-foreground">
                <p className="font-medium text-foreground">{t('consent.ai.whatItMeansTitle')}</p>
                <p>{t('consent.ai.inactiveHint')}</p>
                <ul className="list-disc space-y-1 ps-4">
                  <li>{t('consent.ai.noCommercialUse')}</li>
                  <li>{t('consent.ai.affectedFeatures')}</li>
                  <li>{t('consent.ai.dataPortabilityHint')}</li>
                </ul>
                <Link
                  href="/settings/data"
                  className="inline-flex font-medium text-foreground underline decoration-border underline-offset-2 hover:decoration-foreground"
                >
                  {t('consent.ai.dataPortabilityLink')}
                </Link>
              </div>
            )}
          </SettingsRow>
        </div>
      </SettingsGroup>
    </div>
  )
}

function ToggleRow({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string
  label: string
  description?: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <SettingsRow
      label={label}
      description={description}
      htmlFor={id}
      control={<Switch id={id} checked={checked} onCheckedChange={onChange} />}
    />
  )
}
