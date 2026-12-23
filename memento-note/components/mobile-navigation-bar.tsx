'use client'

import { Menu } from 'lucide-react'
import { usePathname, useSearchParams } from 'next/navigation'
import { useLanguage } from '@/lib/i18n'
import { useOptionalNotebooks } from '@/context/notebooks-context'
import { SETTINGS_TITLE_KEYS } from '@/components/settings/SettingsNav'

/** Translation key (or notebook name) of the current view, shown in the phone top bar. */
function useViewTitle(): string | null {
  const { t } = useLanguage()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const notebooks = useOptionalNotebooks()?.notebooks ?? []

  if (pathname === '/home') {
    const notebookId = searchParams.get('notebook')
    if (notebookId) return notebooks.find((nb) => nb.id === notebookId)?.name ?? null
    if (searchParams.get('reminders') === '1') return t('sidebar.reminders')
    if (searchParams.get('shared') === '1') return t('sidebar.sharedWithMe')
    if (searchParams.get('forceList') === '1') return t('sidebar.inbox')
    return t('shell.today')
  }
  // Settings: the name of the page (General, AI, Data…), as the document title does.
  if (pathname.startsWith('/settings')) {
    const id = Object.keys(SETTINGS_TITLE_KEYS).find(
      (key) => pathname === `/settings/${key}` || pathname.startsWith(`/settings/${key}/`),
    )
    return id ? t(SETTINGS_TITLE_KEYS[id as keyof typeof SETTINGS_TITLE_KEYS]) : t('settings.title')
  }
  const sections: Array<[string, string]> = [
    ['/agents', 'nav.agents'],
    ['/tasks', 'tasks.title'],
    ['/journal', 'journal.title'],
    ['/revision', 'nav.revision'],
    ['/insights', 'nav.insights'],
    ['/lab', 'nav.lab'],
    ['/brainstorm', 'shell.brainstorm'],
    ['/archive', 'sidebar.archive'],
    ['/trash', 'sidebar.trash'],
  ]
  const match = sections.find(([prefix]) => pathname.startsWith(prefix))
  return match ? t(match[1]) : null
}

/**
 * Phone top bar: the menu (notebooks, secondary pages) and the name of the view, so the
 * 48 px are not lost. The bottom bar carries the main destinations.
 */
export function MobileNavigationBar() {
  const { t } = useLanguage()
  const title = useViewTitle()

  return (
    <div className="sticky top-0 z-40 flex h-12 shrink-0 items-center gap-1 border-b border-border bg-background ps-1 pe-4 pt-[env(safe-area-inset-top)] md:hidden">
      <button
        type="button"
        aria-label={t('common.openNav')}
        title={t('common.openNav')}
        onClick={() => window.dispatchEvent(new CustomEvent('open-mobile-sidebar'))}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Menu size={20} aria-hidden />
      </button>
      {title ? (
        <p
          className="min-w-0 flex-1 truncate font-serif text-[19px] leading-none text-foreground"
          dir="auto"
        >
          {title}
        </p>
      ) : null}
    </div>
  )
}
