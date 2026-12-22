'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { resetPassword } from '@/app/actions/auth-reset'
import { AuthField, AuthFooter, AuthHeading, AuthLink, AuthSubmit } from '@/components/auth/auth-ui'
import { MIN_PASSWORD_LENGTH } from '@/lib/auth/password'
import { useLanguage } from '@/lib/i18n'

function ResetPasswordForm() {
  const token = useSearchParams().get('token')
  const router = useRouter()
  const { t } = useLanguage()
  const [pending, setPending] = useState(false)

  if (!token) {
    return (
      <>
        <AuthHeading
          title={t('resetPassword.invalidLinkTitle')}
          description={t('resetPassword.invalidLinkDescription')}
        />
        <AuthLink href="/forgot-password">{t('resetPassword.requestNewLink')}</AuthLink>
      </>
    )
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const password = form.get('password') as string
    if (password !== form.get('confirmPassword')) {
      toast.error(t('resetPassword.passwordMismatch'))
      return
    }

    setPending(true)
    const result = await resetPassword(token, password)
    setPending(false)
    if (!result.success) {
      toast.error(
        t(
          result.error === 'invalidLink'
            ? 'resetPassword.invalidLinkDescription'
            : 'resetPassword.failed',
        ),
      )
      return
    }
    toast.success(t('resetPassword.success'))
    router.push('/login')
  }

  return (
    <>
      <AuthHeading title={t('resetPassword.title')} description={t('resetPassword.description')} />
      <form onSubmit={handleSubmit} className="space-y-5">
        <AuthField
          id="password"
          type="password"
          label={t('resetPassword.newPassword')}
          hint={t('auth.passwordMinChars', { min: MIN_PASSWORD_LENGTH })}
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        <AuthField
          id="confirmPassword"
          type="password"
          label={t('resetPassword.confirmNewPassword')}
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        <AuthSubmit pending={pending}>{t('resetPassword.resetPassword')}</AuthSubmit>
      </form>
      <AuthFooter>
        <AuthLink href="/login">{t('auth.backToLogin')}</AuthLink>
      </AuthFooter>
    </>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  )
}
