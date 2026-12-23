'use client'

import { useLanguage } from '@/lib/i18n'
import { SOURCE_CODE_URL } from '@/lib/project-links'

const HOUR_MS = 60 * 60 * 1000

const LINK =
  'rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Public demo: when this space is erased, and where to get Memento for good. */
export function DemoNotice({ expiresAt, signUpUrl }: { expiresAt: number; signUpUrl?: string }) {
  const { t, language } = useLanguage()
  const hours = Math.max(1, Math.ceil((expiresAt - Date.now()) / HOUR_MS))

  return (
    <div className="mb-1 rounded-lg border border-canvas-border bg-canvas px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
      {/* The hour can change between the server and the browser. */}
      <p suppressHydrationWarning>
        {t('demo.notice', { hours: new Intl.NumberFormat(language).format(hours) })}
      </p>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {signUpUrl && (
          <a href={signUpUrl} target="_blank" rel="noopener noreferrer" className={LINK}>
            {t('auth.signUp')}
          </a>
        )}
        {SOURCE_CODE_URL && (
          <a href={SOURCE_CODE_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
            {t('demo.install')}
          </a>
        )}
      </div>
    </div>
  )
}
