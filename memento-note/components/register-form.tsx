'use client'

import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { register } from '@/app/actions/register'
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
import { MIN_PASSWORD_LENGTH } from '@/lib/auth/password'
import { useLanguage } from '@/lib/i18n'

function SignUpButton() {
  const { pending } = useFormStatus()
  const { t } = useLanguage()
  return <AuthSubmit pending={pending}>{t('auth.signUp')}</AuthSubmit>
}

export function RegisterForm({
  googleAuthEnabled = false,
  isFirstAccount = false,
}: {
  googleAuthEnabled?: boolean
  /** Nobody has an account yet: this one will administer the server. */
  isFirstAccount?: boolean
}) {
  const [error, dispatch] = useActionState(register, undefined)
  const { t } = useLanguage()

  return (
    <>
      <AuthHeading
        title={t('auth.createAccount')}
        description={isFirstAccount ? t('auth.firstAccount') : t('auth.createYourSpaceSubtitle')}
      />

      {error && (
        <AuthMessage tone="error">
          {t(`auth.registerErrors.${error}`, { min: MIN_PASSWORD_LENGTH })}
        </AuthMessage>
      )}

      {googleAuthEnabled && (
        <>
          <GoogleSignInButton label={t('auth.continueWithGoogle')} />
          <AuthDivider label={t('auth.orContinueWith')} />
        </>
      )}

      <form action={dispatch} className="space-y-5">
        <AuthField id="name" label={t('auth.name')} autoComplete="name" minLength={2} required />
        <AuthField id="email" type="email" label={t('auth.email')} autoComplete="email" required />
        <AuthField
          id="password"
          type="password"
          label={t('auth.password')}
          hint={t('auth.passwordMinChars', { min: MIN_PASSWORD_LENGTH })}
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        <AuthField
          id="confirmPassword"
          type="password"
          label={t('auth.confirmPassword')}
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        <SignUpButton />
      </form>

      <AuthFooter>
        {t('auth.hasAccount')} <AuthLink href="/login">{t('auth.signIn')}</AuthLink>
      </AuthFooter>
    </>
  )
}
