'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { confirmEmail } from '@/app/actions/auth-verify'
import { AuthHeading, AuthLink } from '@/components/auth/auth-ui'
import { useLanguage } from '@/lib/i18n'

type Status = 'loading' | 'ok' | 'invalid' | 'expired'

function VerifyEmailContent() {
  const { t } = useLanguage()
  const token = useSearchParams().get('token')
  const [status, setStatus] = useState<Status>(token ? 'loading' : 'invalid')

  useEffect(() => {
    if (!token) return
    let cancelled = false
    confirmEmail(token).then((result) => {
      if (cancelled) return
      if (result.success) setStatus('ok')
      else setStatus(result.error === 'expired' ? 'expired' : 'invalid')
    })
    return () => {
      cancelled = true
    }
  }, [token])

  if (status === 'loading') {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t('auth.verifyLoading')}
      </p>
    )
  }

  if (status === 'ok') {
    return (
      <>
        <AuthHeading
          title={t('auth.verifySuccessTitle')}
          description={t('auth.verifySuccessDescription')}
        />
        <AuthLink href="/login?verified=1">{t('auth.signIn')}</AuthLink>
      </>
    )
  }

  return (
    <>
      <AuthHeading
        title={status === 'expired' ? t('auth.verifyExpiredTitle') : t('auth.verifyInvalidTitle')}
        description={
          status === 'expired'
            ? t('auth.verifyExpiredDescription')
            : t('auth.verifyInvalidDescription')
        }
      />
      <AuthLink href="/check-email">{t('auth.resendVerification')}</AuthLink>
    </>
  )
}

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailContent />
    </Suspense>
  )
}
