'use client'

import { Suspense, useActionState, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { authenticate } from '@/app/actions/auth'
import { resendSignupVerification } from '@/app/actions/auth-verify'
import {
  AuthDivider,
  AuthField,
  AuthFooter,
  AuthHeading,
  AuthLink,
  AuthMessage,
  AuthSubmit,
} from '@/components/auth/auth-ui'
import { GoogleSignInButton } from '@/components/google-sign-in-button'
import { useLanguage } from '@/lib/i18n'

/** Errors that NextAuth puts in the address of the sign-in page. */
const URL_ERRORS: Record<string, string> = {
  SessionRequired: 'auth.sessionExpired',
  OAuthAccountNotLinked: 'auth.oauthAccountNotLinked',
  RegistrationClosed: 'auth.registrationClosed',
}

function SignInButton() {
  const { pending } = useFormStatus()
  const { t } = useLanguage()
  return <AuthSubmit pending={pending}>{t('auth.signIn')}</AuthSubmit>
}

type LoginFormProps = {
  allowRegister?: boolean
  googleAuthEnabled?: boolean
  authError?: string
}

function LoginFormInner({
  allowRegister = true,
  googleAuthEnabled = false,
  authError,
}: LoginFormProps) {
  const [errorMessage, dispatch] = useActionState(authenticate, undefined)
  const { t } = useLanguage()
  const verified = useSearchParams().get('verified') === '1'
  const emailRef = useRef<HTMLInputElement>(null)
  const [resending, setResending] = useState(false)

  const notVerified = errorMessage === 'EMAIL_NOT_VERIFIED'
  const formError =
    errorMessage === 'Invalid credentials.' ? t('auth.invalidCredentials') : errorMessage
  const urlError = authError && (URL_ERRORS[authError] ? t(URL_ERRORS[authError]) : authError)

  const handleResend = async () => {
    const email = emailRef.current?.value.trim()
    if (!email) {
      toast.error(t('auth.verifyMissingEmail'))
      return
    }
    setResending(true)
    const result = await resendSignupVerification(email)
    setResending(false)
    if (result.success) toast.success(t('auth.verifyResent'))
    else toast.error(t('auth.verifyResendFailed'))
  }

  return (
    <>
      <AuthHeading title={t('auth.welcomeBack')} description={t('auth.welcomeBackSubtitle')} />

      {verified && <AuthMessage tone="success">{t('auth.emailVerifiedBanner')}</AuthMessage>}
      {urlError && !errorMessage && <AuthMessage tone="error">{urlError}</AuthMessage>}
      {notVerified && (
        <AuthMessage tone="warning">
          <p>{t('auth.emailNotVerified')}</p>
          <button
            type="button"
            onClick={handleResend}
            disabled={resending}
            className="mt-1 font-medium underline underline-offset-4 disabled:opacity-50"
          >
            {resending ? t('auth.sending') : t('auth.resendVerification')}
          </button>
        </AuthMessage>
      )}
      {formError && !notVerified && <AuthMessage tone="error">{formError}</AuthMessage>}

      {googleAuthEnabled && (
        <>
          <GoogleSignInButton label={t('auth.continueWithGoogle')} />
          <AuthDivider label={t('auth.orContinueWith')} />
        </>
      )}

      <form action={dispatch} className="space-y-5">
        <AuthField
          ref={emailRef}
          id="email"
          type="email"
          label={t('auth.email')}
          autoComplete="email"
          required
        />
        <AuthField
          id="password"
          type="password"
          label={t('auth.password')}
          autoComplete="current-password"
          required
          action={
            <AuthLink href="/forgot-password" className="text-[13px]">
              {t('auth.forgot')}
            </AuthLink>
          }
        />
        <SignInButton />
      </form>

      <AuthFooter>
        {allowRegister ? (
          <>
            {t('auth.noAccount')} <AuthLink href="/register">{t('auth.signUp')}</AuthLink>
          </>
        ) : (
          t('auth.inviteOnly')
        )}
      </AuthFooter>
    </>
  )
}

export function LoginForm(props: LoginFormProps) {
  return (
    <Suspense>
      <LoginFormInner {...props} />
    </Suspense>
  )
}
