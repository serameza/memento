'use client'

import { Flag, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { useLanguage } from '@/lib/i18n'
import { dayFromNow } from '@/lib/tasks/format-due'
import { TASK_PRIORITIES, type TaskDetails, type TaskPriority } from '@/lib/tasks/types'
import { segmentClass, segmentedTrackClass } from '@/components/view-header'
import { cn } from '@/lib/utils'
import { parseDayKey } from '@/lib/utils/format-localized-date'

export const PRIORITY_TONE: Record<TaskPriority, string> = {
  high: 'text-destructive',
  medium: 'text-warning',
  low: 'text-muted-foreground',
}

const QUICK_BUTTON =
  'h-7 rounded-md border border-border px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Deadline and priority of a task: same panel on the tasks page and in the note. */
export function TaskDetailsForm({
  due,
  priority,
  onChange,
}: TaskDetails & { onChange: (change: Partial<TaskDetails>) => void }) {
  const { t } = useLanguage()
  const quickDays = [
    { label: t('time.today'), day: dayFromNow(0) },
    { label: t('time.tomorrow'), day: dayFromNow(1) },
    { label: t('tasks.inAWeek'), day: dayFromNow(7) },
  ]

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="task-due" className="mb-1.5 block text-[13px] font-medium text-foreground">
          {t('tasks.dueDate')}
        </label>
        <div className="flex items-center gap-1">
          <Input
            id="task-due"
            type="date"
            value={due ?? ''}
            onChange={(event) => {
              // Being typed: an incomplete date reads as empty and must not erase the saved one.
              const day = parseDayKey(event.target.value)
              if (day) onChange({ due: day })
            }}
            className="h-8 flex-1 bg-background font-mono text-[13px] tabular-nums"
          />
          {due && (
            <button
              type="button"
              onClick={() => onChange({ due: null })}
              aria-label={t('tasks.removeDate')}
              title={t('tasks.removeDate')}
              className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {quickDays.map(({ label, day }) => (
            <button
              key={day}
              type="button"
              onClick={() => onChange({ due: day })}
              className={cn(QUICK_BUTTON, due === day && 'bg-accent text-foreground')}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p id="task-priority" className="mb-1.5 text-[13px] font-medium text-foreground">
          {t('tasks.priority')}
        </p>
        <div
          role="group"
          aria-labelledby="task-priority"
          className={cn(segmentedTrackClass, 'flex-wrap')}
        >
          {TASK_PRIORITIES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={priority === value}
              // A second click takes the priority away.
              onClick={() => onChange({ priority: priority === value ? null : value })}
              className={segmentClass(priority === value)}
            >
              <Flag className={cn('size-3.5', PRIORITY_TONE[value])} aria-hidden />
              {t(`tasks.priorities.${value}`)}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
