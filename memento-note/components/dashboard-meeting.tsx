'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, BellRing } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { GeneratedCover } from '@/components/generated-cover'
import { getNotebookHue, INBOX_HUE } from '@/lib/theme/notebook-colors'
import { getNoteFeedImage } from '@/lib/note-preview'
import type { Note, Notebook } from '@/lib/types'
import {
  foldText,
  formatClock,
  formatIn,
  formatShortWhen,
  isSameDay,
  localeForLanguage,
  pickQuote,
} from '@/components/dashboard-today-format'

// ─── Data ─────────────────────────────────────────────

interface CalendarEvent {
  id: string
  summary: string
  start: string
  end?: string
  htmlLink?: string
}

interface MeetingNote {
  id: string
  title: string
  notebookId: string | null
  notebookName: string | null
  notebookColor: string | null
  cover: string | null
  quote: string | null
}

/** Words that say "this is a meeting" but not what it is about: never used for matching. */
const STOP_WORDS = new Set([
  // fr
  'avec',
  'pour',
  'dans',
  'sur',
  'les',
  'des',
  'une',
  'aux',
  'par',
  'chez',
  'reunion',
  'point',
  'etape',
  'appel',
  'rdv',
  'rendez',
  'vous',
  'hebdo',
  'equipe',
  'revue',
  'visio',
  'suivi',
  'entretien',
  'seance',
  // en
  'the',
  'and',
  'with',
  'for',
  'from',
  'meeting',
  'call',
  'sync',
  'weekly',
  'daily',
  'team',
  'update',
  'review',
  'zoom',
  'teams',
  'meet',
  'follow',
  'session',
  'catch',
  'chat',
  'prep',
  'standup',
  'stand',
  // de, es, it, pt, nl
  'mit',
  'und',
  'der',
  'die',
  'das',
  'fur',
  'besprechung',
  'termin',
  'con',
  'para',
  'por',
  'del',
  'las',
  'los',
  'reunion',
  'per',
  'della',
  'riunione',
  'com',
  'reuniao',
  'een',
  'het',
  'met',
  'overleg',
])

function keywordsOf(summary: string): string[] {
  const tokens = foldText(summary).match(/[\p{L}\p{N}]+/gu) ?? []
  const seen = new Set<string>()
  const out: string[] = []
  for (const w of tokens) {
    if (w.length < 3 || STOP_WORDS.has(w) || /^\d+$/.test(w) || seen.has(w)) continue
    seen.add(w)
    out.push(w)
  }
  return out
}

function tokensOf(text: string): string[] {
  return foldText(text).match(/[\p{L}\p{N}]+/gu) ?? []
}

/**
 * Notes to reread before a meeting, found WITHOUT AI: words of the event title matched
 * against note titles (full-text search, then a title check) and notebook names.
 */
async function findMeetingNotes(
  summary: string,
  notebooks: Notebook[],
): Promise<{ notes: MeetingNote[]; words: string[] }> {
  const words = keywordsOf(summary)
  if (words.length === 0) return { notes: [], words }

  const matchesWords = (text: string) => {
    const toks = tokensOf(text)
    return words.filter((w) => toks.some((tk) => tk.startsWith(w))).length
  }

  const direct = new Set(notebooks.filter((nb) => matchesWords(nb.name) > 0).map((nb) => nb.id))
  const children = new Set(
    notebooks.filter((nb) => nb.parentId && direct.has(nb.parentId)).map((nb) => nb.id),
  )
  const notebookById = new Map(notebooks.map((nb) => [nb.id, nb]))

  const searchWords = [...words].sort((a, b) => b.length - a.length).slice(0, 3)
  const urls = [
    ...searchWords.map((w) => `/api/notes?search=${encodeURIComponent(w)}&limit=8`),
    ...[...direct, ...children]
      .slice(0, 4)
      .map((id) => `/api/notes?notebookId=${encodeURIComponent(id)}&limit=6`),
  ]
  const results = await Promise.all(
    urls.map((u) =>
      fetch(u, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ),
  )

  const byId = new Map<string, Note>()
  for (const r of results) for (const n of (r?.data ?? []) as Note[]) byId.set(n.id, n)

  const scored = [...byId.values()]
    .map((n) => {
      const titleHits = matchesWords(n.title ?? '')
      const nbScore = n.notebookId
        ? direct.has(n.notebookId)
          ? 2
          : children.has(n.notebookId)
            ? 1
            : 0
        : 0
      return { n, score: titleHits * 2 + nbScore }
    })
    .filter((x) => x.score > 0 && (x.n.title?.trim() || x.n.content))
    .sort(
      (a, b) =>
        b.score - a.score || new Date(b.n.updatedAt).getTime() - new Date(a.n.updatedAt).getTime(),
    )
    .slice(0, 3)

  return {
    words,
    notes: scored.map(({ n }) => {
      const nb = n.notebookId ? notebookById.get(n.notebookId) : undefined
      return {
        id: n.id,
        title: n.title?.trim() || '',
        notebookId: n.notebookId ?? null,
        notebookName: nb?.name ?? null,
        notebookColor: nb?.color ?? null,
        cover: getNoteFeedImage(n),
        quote: pickQuote(n.content, words),
      }
    }),
  }
}

type MeetingState =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'ready'; event: CalendarEvent; notes: MeetingNote[] | null; words: string[] }

/**
 * Next timed event of today from the existing Google Calendar integration. Not connected,
 * nothing left today, or any error: `none` (the card is then replaced or hidden).
 */
export function useNextMeeting(notebooks: Notebook[], notebooksLoading: boolean): MeetingState {
  const [event, setEvent] = useState<CalendarEvent | null | undefined>(undefined)
  const [related, setRelated] = useState<{ notes: MeetingNote[]; words: string[] } | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        // Status first: an unconnected calendar answers 400 to `?events=1`.
        const status = await fetch('/api/integrations/calendar', { cache: 'no-store' }).then((r) =>
          r.ok ? r.json() : null,
        )
        if (!status?.connected) {
          if (!cancelled) setEvent(null)
          return
        }
        const res = await fetch('/api/integrations/calendar?events=1', { cache: 'no-store' })
        if (!res.ok) {
          if (!cancelled) setEvent(null)
          return
        }
        const json = await res.json()
        const now = new Date()
        const next = ((json?.events ?? []) as CalendarEvent[])
          .filter((e) => typeof e.start === 'string' && e.start.includes('T'))
          .filter((e) => {
            const start = new Date(e.start)
            return start.getTime() > now.getTime() && isSameDay(start, now)
          })
          .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())[0]
        if (!cancelled) setEvent(next ?? null)
      } catch {
        if (!cancelled) setEvent(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // Once per event, when the notebook list is there (its identity changes often).
  const searchedFor = useRef<string | null>(null)
  useEffect(() => {
    if (!event || notebooksLoading || searchedFor.current === event.id) return
    searchedFor.current = event.id
    findMeetingNotes(event.summary, notebooks)
      .then(setRelated)
      .catch(() => setRelated({ notes: [], words: keywordsOf(event.summary) }))
  }, [event, notebooks, notebooksLoading])

  if (event === undefined) return { status: 'loading' }
  if (event === null) return { status: 'none' }
  return {
    status: 'ready',
    event,
    notes: related?.notes ?? null,
    words: related?.words ?? keywordsOf(event.summary),
  }
}

// ─── UI ─────────────────────────────────────────────

const cardClass =
  'flex flex-col gap-4 rounded-[18px] border border-border bg-card p-[18px] sm:gap-5 sm:p-6'

function TimeTile({ main, sub }: { main: string; sub?: string | null }) {
  return (
    <div className="flex h-12 min-w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-primary/10 px-2 text-primary sm:h-14 sm:min-w-14 sm:rounded-[14px]">
      <span className="font-mono text-[13px] font-medium leading-none tabular-nums sm:text-[15px]">
        {main}
      </span>
      {sub ? (
        <span className="mt-1 hidden whitespace-nowrap text-xs leading-none sm:block">{sub}</span>
      ) : null}
    </div>
  )
}

function NoteCover({ note, className }: { note: MeetingNote; className?: string }) {
  const hue = note.notebookId
    ? getNotebookHue({ id: note.notebookId, color: note.notebookColor })
    : INBOX_HUE
  return (
    <span className={cn('block overflow-hidden rounded-[10px] bg-muted', className)}>
      {note.cover ? (
        <img src={note.cover} alt="" loading="lazy" className="block h-full w-full object-cover" />
      ) : (
        <GeneratedCover seed={note.id} hue={hue} />
      )}
    </span>
  )
}

export function DashboardMeetingCard({
  event,
  notes,
  onPrepare,
  onSelectNote,
}: {
  event: CalendarEvent
  /** `null` while related notes are being looked up. */
  notes: MeetingNote[] | null
  onPrepare: () => void
  onSelectNote: (id: string, notebookId: string | null) => void
}) {
  const { t, language } = useLanguage()
  const locale = localeForLanguage(language)
  const start = useMemo(() => new Date(event.start), [event.start])
  const prepareLabel = t('todayView.meetingPrepare')

  return (
    <section aria-labelledby="dashboard-meeting-title" className={cardClass}>
      <div className="flex items-center gap-3 sm:gap-4">
        <TimeTile main={formatClock(start, locale)} sub={formatIn(start, locale)} />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{t('todayView.meetingBefore')}</p>
          <h2
            id="dashboard-meeting-title"
            className="mt-0.5 line-clamp-2 font-serif text-[21px] font-normal leading-[1.15] tracking-[-0.01em] text-foreground sm:text-[26px]"
          >
            {event.summary}
          </h2>
        </div>
        <Button
          variant="ink"
          onClick={onPrepare}
          className="hidden h-[38px] shrink-0 px-4 sm:inline-flex"
        >
          {prepareLabel}
          <ArrowRight className="rtl:rotate-180" />
        </Button>
      </div>

      {notes === null ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className={cn('space-y-2.5', i > 0 && 'max-sm:hidden')}>
              <div className="aspect-[2/1] animate-pulse rounded-[10px] bg-muted motion-reduce:animate-none" />
              <div className="h-3 w-2/3 animate-pulse rounded bg-muted motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      ) : notes.length === 0 ? (
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          {t('todayView.meetingNoNotes')}
        </p>
      ) : (
        <ul
          className="grid grid-cols-1 gap-3.5 sm:grid-cols-3"
          aria-label={t('todayView.meetingNotesLabel')}
        >
          {notes.map((note, i) => (
            <li key={note.id} className={cn(i > 0 && 'max-sm:hidden')}>
              <button
                type="button"
                onClick={() => onSelectNote(note.id, note.notebookId)}
                className="group/mnote flex w-full flex-col gap-2.5 rounded-xl text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                <NoteCover
                  note={note}
                  className="aspect-[2/1] w-full transition-opacity duration-150 group-hover/mnote:opacity-90 motion-reduce:transition-none max-sm:aspect-[35/13]"
                />
                <span
                  dir="auto"
                  className={cn(
                    'text-[13px] font-medium text-foreground transition-colors duration-150 group-hover/mnote:text-primary',
                    note.quote && 'max-sm:hidden',
                  )}
                >
                  {note.title || t('homeDashboard.untitled')}
                </span>
                {note.quote ? (
                  <span
                    dir="auto"
                    className="font-serif text-[15px] italic leading-[1.35] text-body-ink sm:line-clamp-3 max-sm:text-[17px] max-sm:leading-[1.4]"
                  >
                    {t('todayView.quoted', { text: note.quote })}
                    <span className="sm:hidden not-italic text-muted-foreground">
                      {' '}
                      — {note.title}
                    </span>
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      )}

      <Button variant="ink" onClick={onPrepare} className="h-[46px] w-full text-sm sm:hidden">
        {prepareLabel}
      </Button>
    </section>
  )
}

/** Stand-in when no meeting is coming today: the next reminder, same card. */
export function DashboardNextReminderCard({
  reminder,
  onOpen,
}: {
  reminder: { id: string; title: string; reminder: string | null; notebookId: string | null }
  onOpen: () => void
}) {
  const { t, language } = useLanguage()
  const locale = localeForLanguage(language)
  const when = reminder.reminder ? new Date(reminder.reminder) : null
  const today = when ? isSameDay(when, new Date()) : false

  return (
    <section aria-labelledby="dashboard-next-reminder-title" className={cardClass}>
      <div className="flex items-center gap-3 sm:gap-4">
        {when ? (
          <TimeTile
            main={formatShortWhen(when.toISOString(), locale)}
            sub={today && when.getTime() > Date.now() ? formatIn(when, locale) : null}
          />
        ) : (
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:size-14 sm:rounded-[14px]">
            <BellRing size={18} aria-hidden />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{t('todayView.nextReminder')}</p>
          <h2
            id="dashboard-next-reminder-title"
            className="mt-0.5 line-clamp-2 font-serif text-[21px] font-normal leading-[1.15] tracking-[-0.01em] text-foreground sm:text-[26px]"
          >
            {reminder.title || t('homeDashboard.untitled')}
          </h2>
        </div>
        <Button
          variant="ink"
          onClick={onOpen}
          className="hidden h-[38px] shrink-0 px-4 sm:inline-flex"
        >
          {t('todayView.openNote')}
          <ArrowRight className="rtl:rotate-180" />
        </Button>
      </div>
      <Button variant="ink" onClick={onOpen} className="h-[46px] w-full text-sm sm:hidden">
        {t('todayView.openNote')}
      </Button>
    </section>
  )
}
