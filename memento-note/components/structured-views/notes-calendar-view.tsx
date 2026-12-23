'use client'

import { useMemo } from 'react'
import { useLanguage } from '@/lib/i18n'
import type { Note } from '@/lib/types'
import type { NotebookSchemaPayload, NotePropertyValues } from '@/lib/structured-views/types'
import { MonthCalendar, type MonthCalendarItem } from '@/components/month-calendar'
import { localDayKey } from '@/lib/utils/format-localized-date'

type NotesCalendarViewProps = {
  notes: Note[]
  schema: NotebookSchemaPayload
  noteValues: Record<string, NotePropertyValues>
  onOpen: (note: Note) => void
}

function dayOf(value: unknown): string | null {
  if (!value || typeof value !== 'string') return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  return isNaN(date.getTime()) ? null : localDayKey(date)
}

export function NotesCalendarView({ notes, schema, noteValues, onOpen }: NotesCalendarViewProps) {
  const { t } = useLanguage()
  const dateProperty = schema.properties.find((p) => p.type === 'date')

  const itemsByDay = useMemo(() => {
    const map = new Map<string, MonthCalendarItem[]>()
    if (!dateProperty) return map
    for (const note of notes) {
      const day = dayOf(noteValues[note.id]?.[dateProperty.id])
      if (!day) continue
      const item = {
        id: note.id,
        label: note.title || t('notes.untitled'),
        onOpen: () => onOpen(note),
      }
      map.set(day, [...(map.get(day) ?? []), item])
    }
    return map
  }, [notes, noteValues, dateProperty, onOpen, t])

  if (!dateProperty) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center" dir="auto">
        <p className="text-sm text-muted-foreground">
          {t('structuredViews.calendarNoDateProperty')}
        </p>
      </div>
    )
  }

  return <MonthCalendar itemsByDay={itemsByDay} />
}
