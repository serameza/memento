'use client'

import { useActionState } from 'react'
import { startDemo } from '@/app/actions/demo'
import { AuthHeading, AuthMessage, AuthSubmit } from '@/components/auth/auth-ui'
import { DEMO_START_FORM } from '@/components/auth/demo-preview'
import { DEMO_ACCOUNT_HOURS, DEMO_MAX_FILE_MB } from '@/lib/demo/mode'
import { useLanguage } from '@/lib/i18n'

/** Sign-in screen of the public demo: one button, no form. */
export function DemoStart() {
  const [error, dispatch, pending] = useActionState(startDemo, undefined)
  const { t } = useLanguage()

  return (
    <>
      <AuthHeading
        title={t('demo.title')}
        description={t('demo.description', { hours: DEMO_ACCOUNT_HOURS })}
      />
      {error && <AuthMessage tone="error">{t(`demo.${error}`)}</AuthMessage>}
      <form id={DEMO_START_FORM} action={dispatch}>
        <AuthSubmit pending={pending}>{t('demo.start')}</AuthSubmit>
      </form>
      <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
        {t('demo.limits', { size: DEMO_MAX_FILE_MB })}
      </p>
    </>
  )
}
