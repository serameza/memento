'use client'

import { useLanguage } from '@/lib/i18n'
import { SettingsHelpBox } from '@/components/settings/settings-help-box'

export function AISettingsHeader() {
  const { t } = useLanguage()

  return (
    <SettingsHelpBox
      title={t('appViews.settings.aiHelp.title')}
      steps={[
        { text: t('appViews.settings.aiHelp.step1') },
        { text: t('appViews.settings.aiHelp.step2') },
        { text: t('appViews.settings.aiHelp.step3') },
        { text: t('appViews.settings.aiHelp.step4') },
        { text: t('appViews.settings.aiHelp.step5') },
      ]}
    />
  )
}
