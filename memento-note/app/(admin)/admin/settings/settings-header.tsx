'use client'

import { useLanguage } from '@/lib/i18n'
import { AdminHeader } from '@/components/admin-ui'

export function SettingsHeader({ config }: { config: Record<string, string> }) {
  const { t } = useLanguage()
  const s = 'appViews.admin.settings'

  return (
    <AdminHeader
      title={t('admin.settings')}
      intro={t(
        config.ALLOW_REGISTRATION !== 'false' ? `${s}.registrationOpen` : `${s}.registrationClosed`,
      )}
    />
  )
}
