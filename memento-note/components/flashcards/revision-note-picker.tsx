'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { FileText, Loader2, Search } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { newNoteHref } from '@/hooks/use-new-note-href'
import { FlashcardGenerateDialog } from './flashcard-generate-dialog'

interface PickableNote {
  id: string
  title: string | null
}

/**
 * Empty state of "Review": pick a note, then the existing card-creation dialog opens.
 * Nothing is sent to the AI until the user clicks "Generate with AI" in that dialog.
 */
export function RevisionNotePicker({ onSaved }: { onSaved: () => void }) {
  const { t } = useLanguage()
  const [query, setQuery] = useState('')
  const [notes, setNotes] = useState<PickableNote[] | null>(null)
  const [hasAnyNote, setHasAnyNote] = useState(true)
  const [chosen, setChosen] = useState<PickableNote | null>(null)

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(
      async () => {
        try {
          const params = new URLSearchParams({ limit: '6' })
          if (query.trim()) params.set('search', query.trim())
          const res = await fetch(`/api/notes?${params}`)
          const data = res.ok ? await res.json() : null
          if (cancelled) return
          const list: PickableNote[] = (data?.data ?? []).map((n: PickableNote) => ({
            id: n.id,
            title: n.title,
          }))
          setNotes(list)
          if (!query.trim()) setHasAnyNote(list.length > 0)
        } catch {
          if (!cancelled) setNotes([])
        }
      },
      query ? 250 : 0,
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query])

  return (
    <section
      aria-labelledby="revision-pick-title"
      className="mt-12 max-w-[600px] rounded-[18px] border border-dashed border-foreground/20 p-5 md:p-6"
    >
      <p id="revision-pick-title" className="font-serif text-[20px] leading-[1.4] text-body-ink">
        {t('appViews.revision.pickTitle')}
      </p>

      {!hasAnyNote ? (
        <div className="mt-4 flex flex-col items-start gap-3">
          <p className="text-[13px] text-muted-foreground">{t('appViews.revision.pickNoNotes')}</p>
          <Button asChild variant="ink" className="h-9 px-4">
            <Link href={newNoteHref(null)}>{t('appViews.revision.pickWrite')}</Link>
          </Button>
        </div>
      ) : (
        <div className="mt-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('appViews.revision.pickSearch')}
              aria-label={t('appViews.revision.pickSearch')}
              className="h-10 w-full rounded-full border border-border bg-background ps-9 pe-4 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="mt-3 min-h-[120px]" aria-live="polite">
            {notes === null ? (
              <div className="flex items-center gap-2 py-6 text-[13px] text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
                {t('common.loading')}
              </div>
            ) : notes.length === 0 ? (
              <p className="py-6 text-[13px] text-muted-foreground">
                {t('appViews.revision.pickNone')}
              </p>
            ) : (
              <ul className="flex flex-col">
                {notes.map((note) => (
                  <li key={note.id}>
                    <button
                      type="button"
                      onClick={() => setChosen(note)}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-start transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span
                        dir="auto"
                        className="min-w-0 flex-1 truncate font-serif text-[17px] leading-[1.3] text-foreground"
                      >
                        {note.title?.trim() || t('notes.untitled')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {chosen ? (
        <FlashcardGenerateDialog
          open
          onClose={() => setChosen(null)}
          noteId={chosen.id}
          noteTitle={chosen.title?.trim() || t('notes.untitled')}
          onSaved={onSaved}
        />
      ) : null}
    </section>
  )
}
