'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n'

export default function MainError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const { t } = useLanguage()

  useEffect(() => {
    console.error('App route error:', error)
  }, [error])

  return (
    <div
      role="alert"
      className="flex min-h-full flex-col items-center justify-center bg-background px-6 py-24 text-center"
    >
      <AlertCircle className="mb-3 size-5 text-faint-foreground" aria-hidden />
      <h1 className="font-serif text-2xl font-medium tracking-tight text-foreground">
        {t('general.error')}
      </h1>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
        {t('admin.error.description')}
      </p>
      <div className="mt-5 flex items-center gap-2">
        <Button type="button" size="sm" onClick={reset}>
          {t('admin.error.retry')}
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/home">{t('nav.home')}</Link>
        </Button>
      </div>
      {error.digest ? (
        <p className="mt-6 font-mono text-xs text-faint-foreground">{error.digest}</p>
      ) : null}
    </div>
  )
}
