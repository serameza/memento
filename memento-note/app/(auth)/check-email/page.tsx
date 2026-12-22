'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { resendSignupVerification } from '@/app/actions/auth-verify'
import { AuthField, AuthFooter, AuthHeading, AuthLink, AuthSubmit } from '@/components/auth/auth-ui'
import { useLanguage } from '@/lib/i18n'

function CheckEmailContent() {
  const { t } = useLanguage()
  const address = useSearchParams().get('email') ?? ''
  const [pending, setPending] = useState(false)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setPending(true)
    const email = new FormData(e.currentTarget).get('email') as string
    const result = await resendSignupVerification(email.trim())
    setPending(false)
    if (result.success) toast.success(t('auth.verifyResent'))
    else toast.error(t('auth.verifyResendFailed'))
  }

  return (
    <>
      <AuthHeading
        title={t('auth.checkEmailTitle')}
        description={
          address
            ? t('auth.checkEmailDescription', { email: address })
            : t('auth.checkEmailDescriptionGeneric')
        }
      />
      <form onSubmit={handleSubmit} className="space-y-5">
        <AuthField
          id="email"
          type="email"
          label={t('auth.email')}
          defaultValue={address}
          autoComplete="email"
          required
        />
        <AuthSubmit pending={pending}>{t('auth.resendVerification')}</AuthSubmit>
      </form>
      <AuthFooter>
        <AuthLink href="/login">{t('auth.backToLogin')}</AuthLink>
      </AuthFooter>
    </>
  )
}

export default function CheckEmailPage() {
  return (
    <Suspense>
      <CheckEmailContent />
    </Suspense>
  )
}
