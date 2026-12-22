'use client'

import type { ReactNode } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDown, ArrowUp, GripVertical, Maximize2, Minimize2, X } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { DashboardWidgetId, DashboardWidgetSize } from '@/lib/dashboard/layout'

/** The card of a module: light fill, 1 px border, same corners as the "Resume here" cards, no shadow. */
const CARD_CLASS = 'rounded-[14px] border bg-card p-4 sm:rounded-2xl sm:p-5'

interface BoardProps {
  /** Modules shown, in order. */
  ids: DashboardWidgetId[]
  sizeOf: (id: DashboardWidgetId) => DashboardWidgetSize
  editing: boolean
  renderWidget: (id: DashboardWidgetId) => ReactNode
  onReorder: (id: DashboardWidgetId, overId: DashboardWidgetId) => void
  onResize: (id: DashboardWidgetId, size: DashboardWidgetSize) => void
  onHide: (id: DashboardWidgetId) => void
}

/**
 * The modules added through "Customise", in a grid: 1 column on a phone, 2 from `md`, 3 from
 * `xl`. A module takes 1 or 2 cells. Outside the edit mode nothing can move; in the edit mode the
 * cards can be dragged (pointer or keyboard), resized, hidden — or moved up / down on a phone.
 */
export function DashboardWidgetBoard({
  ids,
  sizeOf,
  editing,
  renderWidget,
  onReorder,
  onResize,
  onHide,
}: BoardProps) {
  const { t } = useLanguage()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const title = (id: string) => t(`homeDashboard.widgets.${id}`)
  const position = (id: string) => ids.indexOf(id as DashboardWidgetId) + 1

  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      t('homeDashboard.layoutEdit.announcePickedUp', {
        title: title(String(active.id)),
        position: position(String(active.id)),
        total: ids.length,
      }),
    onDragOver: ({ active, over }) =>
      over
        ? t('homeDashboard.layoutEdit.announceMoved', {
            title: title(String(active.id)),
            position: position(String(over.id)),
            total: ids.length,
          })
        : undefined,
    onDragEnd: ({ active, over }) =>
      t('homeDashboard.layoutEdit.announceDropped', {
        title: title(String(active.id)),
        position: position(String(over?.id ?? active.id)),
        total: ids.length,
      }),
    onDragCancel: ({ active }) =>
      t('homeDashboard.layoutEdit.announceCancelled', {
        title: title(String(active.id)),
        position: position(String(active.id)),
      }),
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    onReorder(active.id as DashboardWidgetId, over.id as DashboardWidgetId)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: t('homeDashboard.layoutEdit.dragInstructions') },
      }}
    >
      <SortableContext items={ids} strategy={rectSortingStrategy}>
        <ul
          aria-label={t('todayView.sideLabel')}
          className="grid grid-flow-dense grid-cols-1 gap-4 md:grid-cols-2 md:gap-5 xl:grid-cols-3"
        >
          {ids.map((id, index) => (
            <BoardCard
              key={id}
              id={id}
              size={sizeOf(id)}
              editing={editing}
              isFirst={index === 0}
              isLast={index === ids.length - 1}
              onMoveUp={() => onReorder(id, ids[index - 1])}
              onMoveDown={() => onReorder(id, ids[index + 1])}
              onResize={onResize}
              onHide={onHide}
            >
              {renderWidget(id)}
            </BoardCard>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  )
}

function BoardCard({
  id,
  size,
  editing,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
  onResize,
  onHide,
  children,
}: {
  id: DashboardWidgetId
  size: DashboardWidgetSize
  editing: boolean
  isFirst: boolean
  isLast: boolean
  onMoveUp: () => void
  onMoveDown: () => void
  onResize: (id: DashboardWidgetId, size: DashboardWidgetSize) => void
  onHide: (id: DashboardWidgetId) => void
  children: ReactNode
}) {
  const { t } = useLanguage()
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging, isOver } =
    useSortable({ id, disabled: !editing })
  const name = t(`homeDashboard.widgets.${id}`)
  const wide = size === 2

  const iconButton =
    'inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none md:size-8'

  return (
    <li
      ref={setNodeRef}
      // Only the dragged card follows the pointer. The others stay in place: with cards of 1 and 2
      // cells the sorting strategy would slide them over one another. The target is outlined instead.
      style={isDragging ? { transform: CSS.Translate.toString(transform) } : undefined}
      className={cn(
        'relative min-w-0',
        CARD_CLASS,
        wide && 'md:col-span-2',
        editing ? 'border-dashed border-foreground/30' : 'border-border',
        isDragging && 'z-30 cursor-grabbing border-solid bg-card shadow-none ring-2 ring-ring/40',
        !isDragging && isOver && 'border-solid border-primary ring-2 ring-primary/30',
      )}
    >
      {editing && (
        <div className="-mt-1 mb-3 flex items-center gap-1 border-b border-dashed border-border pb-2">
          {/* Drag handle: pointer and keyboard (Space, arrows). Hidden on a phone, where there is one column. */}
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={t('homeDashboard.layoutEdit.dragHandle', { title: name })}
            title={t('homeDashboard.layoutEdit.dragHandle', { title: name })}
            className={cn(
              iconButton,
              'max-md:hidden -ms-2 cursor-grab touch-none active:cursor-grabbing',
            )}
          >
            <GripVertical size={16} aria-hidden />
          </button>
          <span className="flex-1 max-md:hidden" aria-hidden />

          {/* Phone: one column, so "Move up" / "Move down" instead of dragging. */}
          <div className="flex min-w-0 flex-1 items-center gap-1 md:hidden">
            <button
              type="button"
              onClick={onMoveUp}
              disabled={isFirst}
              aria-label={t('homeDashboard.layoutEdit.moveUp', { title: name })}
              className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-[13px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"
            >
              <ArrowUp size={15} aria-hidden />
              {t('todayView.moveUp')}
            </button>
            <button
              type="button"
              onClick={onMoveDown}
              disabled={isLast}
              aria-label={t('homeDashboard.layoutEdit.moveDown', { title: name })}
              className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-[13px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"
            >
              <ArrowDown size={15} aria-hidden />
              {t('todayView.moveDown')}
            </button>
          </div>

          {/* 1 cell / 2 cells: meaningless on a single column. */}
          <button
            type="button"
            onClick={() => onResize(id, wide ? 1 : 2)}
            aria-pressed={wide}
            aria-label={
              wide
                ? t('homeDashboard.layoutEdit.shrink', { title: name })
                : t('homeDashboard.layoutEdit.grow', { title: name })
            }
            title={
              wide
                ? t('homeDashboard.layoutEdit.shrink', { title: name })
                : t('homeDashboard.layoutEdit.grow', { title: name })
            }
            className={cn(iconButton, 'max-md:hidden')}
          >
            {wide ? <Minimize2 size={15} aria-hidden /> : <Maximize2 size={15} aria-hidden />}
          </button>
          <button
            type="button"
            onClick={() => onHide(id)}
            aria-label={t('homeDashboard.layoutEdit.hide', { title: name })}
            title={t('homeDashboard.layoutEdit.hide', { title: name })}
            className={cn(iconButton, '-me-2')}
          >
            <X size={16} aria-hidden />
          </button>
        </div>
      )}
      {/* In the edit mode the content is inert: the card is only moved, never used. */}
      <div
        inert={editing || undefined}
        className={cn('min-w-0', editing && 'select-none opacity-90')}
      >
        {children}
      </div>
    </li>
  )
}
