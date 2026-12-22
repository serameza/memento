'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n'
import { AdminPage } from '@/components/admin-ui'
import { SettingsPill } from '@/components/settings/settings-rows'

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const { t } = useLanguage()

  useEffect(() => {
    console.error('Admin route error:', error)
  }, [error])

  return (
    <AdminPage>
      <div className="max-w-[640px]">
        <SettingsPill dot tone="destructive">
          {t('general.error')}
        </SettingsPill>
        <h1 className="mt-4 font-serif text-[36px] font-normal leading-[1.08] tracking-[-0.02em] text-foreground sm:text-[44px]">
          {t('admin.error.title')}
        </h1>
        <p className="mt-3 font-serif text-[20px] leading-[1.45] text-body-ink">
          {t('admin.error.description')}
        </p>
        {error.digest ? (
          <p className="mt-3 font-mono text-xs text-muted-foreground">{error.digest}</p>
        ) : null}
        <Button type="button" variant="ink" className="mt-6 px-4" onClick={reset}>
          {t('admin.error.retry')}
        </Button>
      </div>
    </AdminPage>
  )
}
