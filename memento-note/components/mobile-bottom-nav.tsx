'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { BookOpen, CalendarDays, Inbox, Plus, Search } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { useSearchModal } from '@/context/search-modal-context'
import { getInboxCount } from '@/app/actions/notes'
import { NOTE_CHANGE_EVENT } from '@/lib/note-change-sync'
import { useNewNoteHref } from '@/hooks/use-new-note-href'
import { cn } from '@/lib/utils'

/**
 * Phone navigation: "Today, Notebooks, +, To sort, Search", always visible
 * (hidden navigation is used far less on mobile).
 * "Notebooks" opens the notebook tree (the sidebar drawer). Hidden while a note is being
 * edited, where the formatting toolbar takes the bottom of the screen.
 */
export function MobileBottomNav() {
  const { t, language } = useLanguage()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { open: openSearch } = useSearchModal()
  const newNoteHref = useNewNoteHref()
  const [inboxCount, setInboxCount] = useState(0)

  useEffect(() => {
    let cancelled = false
    const refresh = () => {
      getInboxCount()
        .then((n) => {
          if (!cancelled) setInboxCount(n)
        })
        .catch(() => {})
    }
    refresh()
    window.addEventListener(NOTE_CHANGE_EVENT, refresh)
    return () => {
      cancelled = true
      window.removeEventListener(NOTE_CHANGE_EVENT, refresh)
    }
  }, [pathname])

  if (searchParams.get('openNote')) return null

  const onHome = pathname === '/home'
  const isToday = onHome && !searchParams.get('forceList') && !searchParams.get('notebook')
  const isNotebook = onHome && !!searchParams.get('notebook')
  const isInbox =
    onHome &&
    searchParams.get('forceList') === '1' &&
    !searchParams.get('notebook') &&
    !searchParams.get('reminders') &&
    !searchParams.get('shared')

  const item =
    'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
  const tone = (active: boolean) => (active ? 'text-foreground' : 'text-muted-foreground')
  const fmt = new Intl.NumberFormat(language)

  return (
    <nav
      aria-label={t('common.mainNavigation')}
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <Link
        href="/home"
        className={cn(item, tone(isToday))}
        aria-current={isToday ? 'page' : undefined}
      >
        <CalendarDays size={20} aria-hidden />
        {t('shell.today')}
      </Link>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent('open-mobile-sidebar'))}
        className={cn(item, tone(isNotebook))}
        aria-current={isNotebook ? 'page' : undefined}
      >
        <BookOpen size={20} aria-hidden />
        {t('nav.notebooks')}
      </button>
      <Link
        href={newNoteHref}
        className={cn(item, 'text-foreground')}
        aria-label={t('notes.newNote')}
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <Plus size={20} aria-hidden />
        </span>
      </Link>
      <Link
        href="/home?forceList=1"
        className={cn(item, tone(isInbox), 'relative')}
        aria-current={isInbox ? 'page' : undefined}
      >
        <Inbox size={20} aria-hidden />
        {t('todayView.inboxTitle')}
        {inboxCount > 0 && (
          <>
            <span
              aria-hidden
              className="absolute top-1.5 start-[calc(50%+6px)] min-w-[18px] rounded-full bg-primary px-1 text-center font-mono text-xs leading-[18px] text-primary-foreground"
            >
              {inboxCount > 99 ? `${fmt.format(99)}+` : fmt.format(inboxCount)}
            </span>
            <span className="sr-only">
              {t('shell.inboxWaiting', { count: fmt.format(inboxCount) })}
            </span>
          </>
        )}
      </Link>
      <button type="button" onClick={openSearch} className={cn(item, 'text-muted-foreground')}>
        <Search size={20} aria-hidden />
        {t('nav.search')}
      </button>
    </nav>
  )
}
