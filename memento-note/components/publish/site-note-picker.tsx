'use client'

import { useId } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export interface SiteNoteItem {
  id: string
  title: string
  excerpt: string
  selected: boolean
  /** The note changed since the site was published. */
  changed: boolean
}

/** The list only moves vertically. */
const restrictToVerticalAxis: Modifier = ({ transform }) => ({ ...transform, x: 0 })

function Row({
  item,
  index,
  count,
  disabled,
  onToggle,
  onMove,
}: {
  item: SiteNoteItem
  index: number
  count: number
  disabled?: boolean
  onToggle: (id: string) => void
  onMove: (from: number, to: number) => void
}) {
  const { t } = useLanguage()
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled })
  const checkboxId = useId()
  const title = item.title.trim() || t('publishDialog.untitled')

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        'group relative flex items-start gap-1.5 border-b border-border bg-popover py-2 pe-1 ps-0.5 last:border-b-0',
        isDragging &&
          'z-10 rounded-md border-transparent shadow-[0_6px_22px_-6px_rgb(0_0_0/0.3)] ring-1 ring-border',
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        disabled={disabled}
        aria-label={t('notebookSite.dragHandle', { title })}
        className="mt-px inline-flex size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground/70 outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 active:cursor-grabbing disabled:opacity-50"
      >
        <GripVertical className="size-4" aria-hidden />
      </button>

      <Checkbox
        id={checkboxId}
        checked={item.selected}
        onCheckedChange={() => onToggle(item.id)}
        disabled={disabled}
        className="mt-1"
      />

      <label
        htmlFor={checkboxId}
        className={cn('min-w-0 flex-1 cursor-pointer select-none', !item.selected && 'opacity-60')}
      >
        <span className="block truncate text-[13px] font-medium leading-snug" dir="auto">
          {title}
        </span>
        {item.excerpt && (
          <span
            className="block truncate text-[11px] leading-snug text-muted-foreground"
            dir="auto"
          >
            {item.excerpt}
          </span>
        )}
      </label>

      {item.changed && item.selected && (
        <span
          className="mt-0.5 shrink-0 rounded-full bg-warning/15 px-1.5 py-0.5 text-[10px] font-medium leading-none text-foreground"
          title={t('notebookSite.noteChangedHint')}
        >
          {t('notebookSite.noteChanged')}
        </span>
      )}

      <div className="flex shrink-0 items-center">
        <button
          type="button"
          onClick={() => onMove(index, index - 1)}
          disabled={disabled || index === 0}
          aria-label={t('notebookSite.moveUp', { title })}
          className="inline-flex size-6 items-center justify-center rounded text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-30"
        >
          <ArrowUp className="size-3.5" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => onMove(index, index + 1)}
          disabled={disabled || index === count - 1}
          aria-label={t('notebookSite.moveDown', { title })}
          className="inline-flex size-6 items-center justify-center rounded text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-30"
        >
          <ArrowDown className="size-3.5" aria-hidden />
        </button>
      </div>
    </li>
  )
}

/**
 * The notes of the site: tick the ones to publish and put them in reading order. Reordering works by dragging
 * the handle (mouse, touch, or keyboard: Space, arrows, Space) and with the up/down buttons.
 */
export function SiteNotePicker({
  items,
  onChange,
  disabled,
}: {
  items: SiteNoteItem[]
  onChange: (items: SiteNoteItem[]) => void
  disabled?: boolean
}) {
  const { t } = useLanguage()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const selectedCount = items.filter((i) => i.selected).length

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return
    onChange(arrayMove(items, from, to))
  }
  const toggle = (id: string) =>
    onChange(items.map((i) => (i.id === id ? { ...i, selected: !i.selected } : i)))
  const setAll = (selected: boolean) => onChange(items.map((i) => ({ ...i, selected })))
  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const from = items.findIndex((i) => i.id === active.id)
    const to = items.findIndex((i) => i.id === over.id)
    if (from >= 0 && to >= 0) move(from, to)
  }

  const linkButton =
    'rounded text-xs font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:underline focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-50'

  if (items.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
        {t('notebookSite.noNotes')}
      </p>
    )
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {t('notebookSite.selectedCount', { selected: selectedCount, total: items.length })}
        </span>
        <span className="flex items-center gap-3">
          <button
            type="button"
            className={linkButton}
            onClick={() => setAll(true)}
            disabled={disabled || selectedCount === items.length}
          >
            {t('notebookSite.selectAll')}
          </button>
          <button
            type="button"
            className={linkButton}
            onClick={() => setAll(false)}
            disabled={disabled || selectedCount === 0}
          >
            {t('notebookSite.selectNone')}
          </button>
        </span>
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis]}
        onDragEnd={onDragEnd}
        accessibility={{
          screenReaderInstructions: { draggable: t('notebookSite.dragInstructions') },
        }}
      >
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ul
            className="max-h-[17rem] overflow-y-auto overscroll-contain rounded-lg border border-border"
            aria-label={t('notebookSite.notesTitle')}
          >
            {items.map((item, index) => (
              <Row
                key={item.id}
                item={item}
                index={index}
                count={items.length}
                disabled={disabled}
                onToggle={toggle}
                onMove={move}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
        {t('notebookSite.reorderHint')}
      </p>
    </div>
  )
}
