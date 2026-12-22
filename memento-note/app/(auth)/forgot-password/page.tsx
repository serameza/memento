'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { forgotPassword } from '@/app/actions/auth-reset'
import { AuthField, AuthFooter, AuthHeading, AuthLink, AuthSubmit } from '@/components/auth/auth-ui'
import { useLanguage } from '@/lib/i18n'

export default function ForgotPasswordPage() {
  const { t } = useLanguage()
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setPending(true)
    const result = await forgotPassword(new FormData(e.currentTarget).get('email') as string)
    setPending(false)
    if (result.success) setSent(true)
    else
      toast.error(
        t(
          result.error === 'tooManyAttempts'
            ? 'auth.registerErrors.tooManyAttempts'
            : 'resetPassword.requestFailed',
        ),
      )
  }

  return (
    <>
      {sent ? (
        <AuthHeading title={t('auth.checkYourEmail')} description={t('auth.resetEmailSent')} />
      ) : (
        <>
          <AuthHeading
            title={t('auth.forgotPasswordTitle')}
            description={t('auth.forgotPasswordDescription')}
          />
          <form onSubmit={handleSubmit} className="space-y-5">
            <AuthField
              id="email"
              type="email"
              label={t('auth.email')}
              autoComplete="email"
              required
            />
            <AuthSubmit pending={pending}>{t('auth.sendResetLink')}</AuthSubmit>
          </form>
        </>
      )}
      <AuthFooter>
        <AuthLink href="/login">{t('auth.backToLogin')}</AuthLink>
      </AuthFooter>
    </>
  )
}
