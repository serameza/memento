'use client'

import { useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import type { Note } from '@/lib/types'
import type { NotebookSchemaPayload, NotePropertyValues } from '@/lib/structured-views/types'
import { getNoteDisplayTitle } from '@/lib/note-preview'
import { useLanguage } from '@/lib/i18n'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

type NotesKanbanViewProps = {
  notes: Note[]
  schema: NotebookSchemaPayload
  noteValues: Record<string, NotePropertyValues>
  onOpen: (note: Note) => void
  onPropertyChange: (noteId: string, propertyId: string, value: unknown) => void
  onCreateNote: (prefill: Record<string, unknown>) => void
  onSetGroupProperty: (propertyId: string) => void
  onQuickAddKanbanStatus?: () => void
}

function DraggableCard({
  note,
  onOpen,
  dragDisabled,
}: {
  note: Note
  onOpen: (note: Note) => void
  dragDisabled?: boolean
}) {
  const { t } = useLanguage()
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: note.id,
    disabled: dragDisabled,
  })
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(dragDisabled ? {} : listeners)}
      {...(dragDisabled ? {} : attributes)}
      className={cn(
        'rounded-xl border border-border bg-card px-3 py-2.5 transition-[border-color,box-shadow] duration-150 hover:border-foreground/15 hover:shadow-warm motion-reduce:transition-none',
        !dragDisabled && 'cursor-grab active:cursor-grabbing touch-none',
        isDragging && 'opacity-40',
      )}
    >
      <button
        type="button"
        onClick={() => onOpen(note)}
        className="pointer-events-auto w-full rounded-sm text-start font-serif text-[15px] leading-snug text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        dir="auto"
      >
        {getNoteDisplayTitle(note, t('notes.untitled'))}
      </button>
    </div>
  )
}

function DroppableColumn({
  id,
  children,
  className,
}: {
  id: string
  children: React.ReactNode
  className?: string
}) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div
      ref={setNodeRef}
      className={cn(
        className,
        'rounded-lg transition-colors duration-150',
        isOver && 'bg-accent/60',
      )}
    >
      {children}
    </div>
  )
}

export function NotesKanbanView({
  notes,
  schema,
  noteValues,
  onOpen,
  onPropertyChange,
  onCreateNote,
  onSetGroupProperty,
  onQuickAddKanbanStatus,
}: NotesKanbanViewProps) {
  const { t } = useLanguage()
  const [activeId, setActiveId] = useState<string | null>(null)

  const selectProps = schema.properties.filter((p) => p.type === 'select')
  const groupPropId =
    schema.viewSettings.kanbanGroupPropertyId &&
    selectProps.some((p) => p.id === schema.viewSettings.kanbanGroupPropertyId)
      ? schema.viewSettings.kanbanGroupPropertyId
      : (selectProps[0]?.id ?? null)

  const groupProp = selectProps.find((p) => p.id === groupPropId) ?? null

  const columns = useMemo(() => {
    if (!groupProp) {
      return [
        {
          id: 'col:__none',
          label: t('structuredViews.kanbanAllNotes'),
          value: null as string | null,
        },
      ]
    }
    const cols = groupProp.options.map((opt) => ({ id: `col:${opt}`, label: opt, value: opt }))
    return [
      ...cols,
      { id: 'col:__none', label: t('structuredViews.kanbanUnassigned'), value: null },
    ]
  }, [groupProp, t])

  const notesByColumn = useMemo(() => {
    const map = new Map<string, Note[]>()
    for (const col of columns) map.set(col.id, [])
    for (const note of notes) {
      if (!groupProp) {
        map.get('col:__none')?.push(note)
        continue
      }
      const raw = noteValues[note.id]?.[groupProp.id]
      const val = typeof raw === 'string' ? raw : null
      const colId = val && groupProp.options.includes(val) ? `col:${val}` : 'col:__none'
      map.get(colId)?.push(note)
    }
    return map
  }, [notes, noteValues, groupProp, columns])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))

  const handleDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id))
  const handleDragEnd = (e: DragEndEvent) => {
    setActiveId(null)
    const noteId = String(e.active.id)
    const overId = e.over?.id ? String(e.over.id) : null
    if (!overId || !groupProp || !overId.startsWith('col:')) return
    const value = overId === 'col:__none' ? null : overId.slice(4)
    onPropertyChange(noteId, groupProp.id, value)
  }

  const activeNote = activeId ? notes.find((n) => n.id === activeId) : null

  return (
    <div className="space-y-4">
      {!groupProp && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-subtle px-4 py-3 sm:flex-row sm:items-center">
          <p className="text-[13px] text-muted-foreground flex-1">
            {t('structuredViews.kanbanSingleColumnHint')}
          </p>
          {onQuickAddKanbanStatus && (
            <button
              type="button"
              onClick={onQuickAddKanbanStatus}
              className="inline-flex h-7 shrink-0 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('structuredViews.kanbanAddStatusColumns')}
            </button>
          )}
        </div>
      )}

      {groupProp && selectProps.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-muted-foreground">
            {t('structuredViews.kanbanGroupBy')}
          </span>
          <select
            value={groupProp.id}
            onChange={(e) => onSetGroupProperty(e.target.value)}
            className="h-7 rounded-md border border-border bg-background px-2 text-[13px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {selectProps.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <div className="flex min-h-[420px] gap-3 overflow-x-auto pb-4">
          {columns.map((col) => {
            const colNotes = notesByColumn.get(col.id) ?? []
            return (
              <div
                key={col.id}
                className="flex w-[264px] flex-shrink-0 flex-col rounded-2xl bg-surface-subtle"
              >
                <div className="flex h-10 items-center justify-between gap-2 px-3">
                  <span className="truncate text-xs font-medium text-muted-foreground" dir="auto">
                    {col.label}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {colNotes.length}
                  </span>
                </div>
                <DroppableColumn id={col.id} className="min-h-[120px] flex-1 space-y-1.5 px-2 pb-2">
                  {colNotes.map((note) => (
                    <DraggableCard
                      key={note.id}
                      note={note}
                      onOpen={onOpen}
                      dragDisabled={!groupProp}
                    />
                  ))}
                </DroppableColumn>
                {groupProp && (
                  <button
                    type="button"
                    onClick={() => onCreateNote({ [groupProp.id]: col.value })}
                    className="mx-2 mb-2 flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Plus size={14} />
                    {t('structuredViews.newNoteInColumn')}
                  </button>
                )}
              </div>
            )
          })}
        </div>
        <DragOverlay>
          {activeNote ? (
            <div className="w-[248px] rounded-xl border border-border bg-card px-3 py-2.5 shadow-warm">
              <span className="font-serif text-[15px]">
                {getNoteDisplayTitle(activeNote, t('notes.untitled'))}
              </span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  )
}
