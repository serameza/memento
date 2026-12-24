'use client'

import { useRouter } from 'next/navigation'
import { ChevronDown, Globe } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/lib/i18n/languages'

/** Language of the page, and of the demo that it opens. Until a choice, the one of the browser. */
export function LanguagePicker() {
  const { language, setLanguage, t } = useLanguage()
  const router = useRouter()

  return (
    <div className="relative -me-2.5 flex items-center text-[13px] font-medium">
      <Globe aria-hidden className="pointer-events-none absolute start-2.5 size-4" />
      <select
        aria-label={t('demo.language')}
        value={language}
        onChange={(event) => {
          setLanguage(event.target.value as SupportedLanguage)
          router.refresh() // the server chooses the picture and the reading direction
        }}
        className="h-9 cursor-pointer appearance-none rounded-lg bg-transparent pe-8 ps-8 [field-sizing:content] hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {SUPPORTED_LANGUAGES.map((code) => (
          <option key={code} value={code} className="bg-popover text-popover-foreground">
            {t(`languages.${code}`)}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute end-2.5 size-3.5" />
    </div>
  )
}
