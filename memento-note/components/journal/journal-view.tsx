'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { NotebookPen } from 'lucide-react'
import { getJournal } from '@/app/actions/journal'
import { JournalCalendar } from '@/components/journal/journal-calendar'
import { Button } from '@/components/ui/button'
import { ViewEmpty, ViewFrame, ViewHeader } from '@/components/view-header'
import { useOpenJournalDay } from '@/hooks/use-open-journal-day'
import { useLanguage } from '@/lib/i18n'
import { JOURNAL_PAGE, type Journal, type JournalEntry } from '@/lib/journal/types'
import { calendarMonthOf, dateOfDayKey, formatFullDay } from '@/lib/utils/format-localized-date'

/** One note per day: the calendar on the side, what was written from the latest day down. */
export function JournalView({ initialJournal }: { initialJournal: Journal }) {
  const { t, language } = useLanguage()
  const { openDay, opening } = useOpenJournalDay()
  const [{ days, entries }, setJournal] = useState(initialJournal)
  const [count, setCount] = useState(JOURNAL_PAGE)
  const writtenDays = useMemo(() => new Set(days), [days])

  const load = useCallback(async (wanted: number) => {
    try {
      setJournal(await getJournal(wanted))
      setCount(wanted)
    } catch {
      // Offline: what is already shown stays.
    }
  }, [])

  // "Back" from a note shows the page as it was left, and an entry may change in another tab.
  useEffect(() => {
    void load(count)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load(count)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load, count])

  const months = useMemo(() => {
    const groups: Array<{ label: string; entries: Array<JournalEntry & { dayOfMonth: number }> }> =
      []
    for (const entry of entries) {
      const date = dateOfDayKey(entry.day)
      const { start, label } = calendarMonthOf(date, language)
      const dayOfMonth = Math.round((date.getTime() - start.getTime()) / 86_400_000) + 1
      if (groups.at(-1)?.label !== label) groups.push({ label, entries: [] })
      groups.at(-1)?.entries.push({ ...entry, dayOfMonth })
    }
    return groups
  }, [entries, language])

  return (
    <div className="flex min-h-full flex-col bg-background pb-20">
      <ViewHeader
        title={t('journal.title')}
        description={t('journal.description')}
        actions={
          <Button variant="ink" disabled={opening} onClick={() => void openDay()}>
            <NotebookPen aria-hidden />
            {t('journal.today')}
          </Button>
        }
      />

      <ViewFrame width="wide">
        <div className="flex flex-col gap-10 lg:flex-row-reverse lg:items-start lg:gap-16">
          <aside className="w-full max-w-[300px] shrink-0 max-lg:mx-auto lg:sticky lg:top-6">
            <JournalCalendar
              writtenDays={writtenDays}
              disabled={opening}
              onOpenDay={(day) => void openDay(day)}
            />
          </aside>

          <div className="min-w-0 flex-1">
            {entries.length === 0 ? (
              <ViewEmpty
                icon={<NotebookPen aria-hidden />}
                title={t('journal.emptyTitle')}
                description={t('journal.emptyHint')}
              />
            ) : (
              <div className="space-y-8">
                {months.map((month) => (
                  <section key={month.label} aria-label={month.label}>
                    <h2 className="pb-2 text-[13px] font-medium text-foreground first-letter:uppercase">
                      {month.label}
                    </h2>
                    <ul className="border-t border-border">
                      {month.entries.map((entry) => (
                        <EntryRow
                          key={entry.id}
                          entry={entry}
                          disabled={opening}
                          onOpen={() => void openDay(entry.day)}
                        />
                      ))}
                    </ul>
                  </section>
                ))}
                {entries.length < days.length && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void load(count + JOURNAL_PAGE)}
                  >
                    {t('journal.showMore')}
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </ViewFrame>
    </div>
  )
}

function EntryRow({
  entry,
  disabled,
  onOpen,
}: {
  entry: JournalEntry & { dayOfMonth: number }
  disabled: boolean
  onOpen: () => void
}) {
  const { t, language } = useLanguage()
  const date = dateOfDayKey(entry.day)
  const fullDay = formatFullDay(date, language)
  const title = entry.title?.trim()
  // The date is already beside it: only a title the user chose is worth a line.
  const isDate = title === entry.day || title?.toLowerCase() === fullDay.toLowerCase()
  const ownTitle = title && !isDate ? title : null

  return (
    <li className="border-b border-border">
      <button
        type="button"
        disabled={disabled}
        onClick={onOpen}
        aria-label={t('journal.openDay', { date: fullDay })}
        className="flex w-full items-start gap-4 rounded-sm py-3.5 text-start transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-6"
      >
        <span className="w-12 shrink-0 text-center">
          <span className="block font-serif text-3xl leading-none tabular-nums text-foreground">
            {new Intl.NumberFormat(language).format(entry.dayOfMonth)}
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {new Intl.DateTimeFormat(language, { weekday: 'short' }).format(date)}
          </span>
        </span>
        <span className="min-w-0 flex-1 self-center" dir="auto">
          {ownTitle && (
            <span className="mb-0.5 block truncate font-serif text-xl font-medium text-foreground">
              {ownTitle}
            </span>
          )}
          {entry.excerpt ? (
            <span className="line-clamp-2 text-sm text-body-ink [overflow-wrap:anywhere]">
              {entry.excerpt}
            </span>
          ) : (
            !ownTitle && (
              <span className="text-sm text-muted-foreground">{t('journal.emptyEntry')}</span>
            )
          )}
        </span>
        {entry.image && (
          <img
            src={entry.image}
            alt=""
            loading="lazy"
            className="size-14 shrink-0 rounded-lg object-cover"
          />
        )}
      </button>
    </li>
  )
}
