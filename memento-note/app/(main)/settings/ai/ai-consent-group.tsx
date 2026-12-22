'use client'

import Link from 'next/link'
import { useLanguage } from '@/lib/i18n'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { Button } from '@/components/ui/button'
import { SettingsGroup, SettingsPill, SettingsRow } from '@/components/settings/settings-rows'

/** AI consent (GDPR), shown next to the provider and key so the three read as one story. */
export function AiConsentGroup() {
  const { t } = useLanguage()
  const { hasAiConsent, revokeConsent, requestAiConsent } = useAiConsent()

  return (
    <SettingsGroup
      id="consent"
      title={t('appViews.settings.ai.consentGroup')}
      description={t('appViews.settings.ai.consentDesc')}
    >
      <SettingsRow
        label={
          <span className="inline-flex flex-wrap items-center gap-2">
            {t('consent.ai.revocationTitle')}
            <SettingsPill dot tone={hasAiConsent ? 'success' : 'neutral'}>
              {hasAiConsent ? t('consent.ai.statusActive') : t('consent.ai.statusInactive')}
            </SettingsPill>
          </span>
        }
        description={
          <>
            {hasAiConsent ? t('consent.ai.revocationDescription') : t('consent.ai.inactiveHint')}{' '}
            <Link
              href="/settings/general?highlight=aiConsent"
              className="font-medium text-foreground underline decoration-border underline-offset-2 hover:decoration-foreground"
            >
              {t('appViews.settings.ai.consentDetails')}
            </Link>
          </>
        }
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
      />
    </SettingsGroup>
  )
}
