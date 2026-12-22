'use client'

import { usePathname } from 'next/navigation'
import { SettingsNav } from '@/components/settings'
import { SETTINGS_TITLE_KEYS, settingsSectionFromPath } from '@/components/settings/SettingsNav'
import { SettingsDocumentTitle } from '@/components/settings/settings-document-title'
import { useLanguage } from '@/lib/i18n'
import { VIEW_FRAME_CLASS, VIEW_TOP_CLASS } from '@/components/view-header'
import { cn } from '@/lib/utils'

/**
 * Settings frame.
 * Serif title (56 px) and a serif intro sentence that changes with the section.
 * Title = name of the page. Navigation: a grouped column inside the canvas from xl, a vertical list below (see SettingsNav).
 */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage()
  const section = settingsSectionFromPath(usePathname())

  return (
    <div className="min-h-full w-full bg-background">
      <SettingsDocumentTitle />
      <div className={cn(VIEW_FRAME_CLASS, VIEW_TOP_CLASS, 'pb-24')}>
        <header className="max-w-[760px]">
          <h1 className="min-w-0 break-words font-serif text-[44px] font-normal leading-[1.02] tracking-[-0.025em] text-foreground [overflow-wrap:anywhere] sm:text-[56px]">
            {t(SETTINGS_TITLE_KEYS[section])}
          </h1>
          <p className="mt-3 font-serif text-[20px] leading-[1.45] text-body-ink md:mt-4 md:text-[23px]">
            {t(`appViews.settings.intro.${section}`)}
          </p>
        </header>

        <div className="mt-7 md:mt-10 xl:mt-12 xl:grid xl:grid-cols-[196px_minmax(0,1fr)] xl:gap-14">
          <SettingsNav />
          <div className="min-w-0 max-w-[720px] space-y-12 max-xl:mt-8">{children}</div>
        </div>
      </div>
    </div>
  )
}
