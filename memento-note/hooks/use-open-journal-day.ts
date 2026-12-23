'use client'

import { useCallback, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { openJournalDay } from '@/app/actions/journal'
import { useNotebooks } from '@/context/notebooks-context'
import { useLanguage } from '@/lib/i18n'
import { markFreshNote } from '@/lib/navigation/fresh-notes'
import { noteInNotebookPath } from '@/lib/navigation/open-note'
import { emitNoteChange } from '@/lib/note-change-sync'
import { dateOfDayKey, formatFullDay, localDayKey } from '@/lib/utils/format-localized-date'

/** Opens the journal entry of a day (today by default), created the first time. */
export function useOpenJournalDay() {
  const { t, language } = useLanguage()
  const router = useRouter()
  const { notebooks, refreshNotebooks } = useNotebooks()
  const [opening, setOpening] = useState(false)

  const openDay = useCallback(
    async (day: string = localDayKey(new Date())) => {
      setOpening(true)
      try {
        const title = formatFullDay(dateOfDayKey(day), language)
        const { note, created } = await openJournalDay({
          day,
          title,
          notebookName: t('journal.title'),
        })
        if (created) {
          markFreshNote(note.id, title)
          emitNoteChange({ type: 'created', note })
          // The very first entry creates the notebook too.
          if (!notebooks.some((notebook) => notebook.id === note.notebookId)) {
            void refreshNotebooks()
          }
        }
        router.push(`${noteInNotebookPath(note.id, note.notebookId)}&from=journal`)
      } catch {
        toast.error(t('journal.openFailed'))
      } finally {
        setOpening(false)
      }
    },
    [t, language, router, notebooks, refreshNotebooks],
  )

  return { openDay, opening }
}
