'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronDown,
  Flag,
  List,
  ListTodo,
  Search,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { getTasks, updateTask } from '@/app/actions/tasks'
import { MonthCalendar, type MonthCalendarItem } from '@/components/month-calendar'
import { notebookHueFor } from '@/components/note-editor/notebook-trail'
import { PRIORITY_TONE, TaskDetailsForm } from '@/components/tasks/task-details-form'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  ViewEmpty,
  ViewFrame,
  ViewHeader,
  segmentClass,
  segmentedTrackClass,
} from '@/components/view-header'
import { useNotebooks } from '@/context/notebooks-context'
import { useLanguage } from '@/lib/i18n'
import { noteInNotebookPath } from '@/lib/navigation/open-note'
import { formatDueDay } from '@/lib/tasks/format-due'
import {
  TASK_PRIORITIES,
  type NoteTask,
  type TaskDetails,
  type TaskEdit,
  type TaskPriority,
} from '@/lib/tasks/types'
import { cn } from '@/lib/utils'
import { localDayKey } from '@/lib/utils/format-localized-date'

const FILTERS = ['todo', 'overdue', 'dated', 'done'] as const
type Filter = (typeof FILTERS)[number]
const LAYOUTS = [
  ['list', List],
  ['calendar', CalendarDays],
] as const
type Layout = (typeof LAYOUTS)[number][0]
type GroupKey = 'overdue' | 'today' | 'upcoming' | 'undated'

const taskKey = (task: NoteTask) => `${task.noteId}:${task.index}`
const isOverdue = (task: NoteTask, today: string) =>
  !task.checked && task.due !== null && task.due < today

function matchesFilter(task: NoteTask, filter: Filter, today: string): boolean {
  if (filter === 'done') return task.checked
  if (filter === 'overdue') return isOverdue(task, today)
  return !task.checked && (filter === 'todo' || task.due !== null)
}

const taskPath = (task: NoteTask) =>
  task.shared
    ? `/home?shared=1&forceList=1&openNote=${encodeURIComponent(task.noteId)}`
    : noteInNotebookPath(task.noteId, task.notebookId)

const priorityRank = ({ priority }: TaskDetails) =>
  priority ? TASK_PRIORITIES.indexOf(priority) : TASK_PRIORITIES.length

/**
 * Tasks to do by deadline, the most pressing first; undated ones keep the order of the notes.
 * `placeOf` gives the date and priority that decide where a task is shown.
 */
function groupByDeadline(
  tasks: NoteTask[],
  today: string,
  placeOf: (task: NoteTask) => TaskDetails,
): Array<[GroupKey, NoteTask[]]> {
  const groups: Record<GroupKey, NoteTask[]> = { overdue: [], today: [], upcoming: [], undated: [] }
  for (const task of tasks) {
    const { due } = placeOf(task)
    if (!due) groups.undated.push(task)
    else if (due < today) groups.overdue.push(task)
    else if (due === today) groups.today.push(task)
    else groups.upcoming.push(task)
  }
  for (const group of Object.values(groups)) {
    group.sort((a, b) => {
      const [first, second] = [placeOf(a), placeOf(b)]
      return (
        (first.due ?? '').localeCompare(second.due ?? '') ||
        priorityRank(first) - priorityRank(second)
      )
    })
  }
  return (Object.entries(groups) as Array<[GroupKey, NoteTask[]]>).filter(
    ([, group]) => group.length > 0,
  )
}

/** Every task of every note in one place: tick, date, priority, and the way back to the note. */
export function TasksView({ initialTasks }: { initialTasks: NoteTask[] }) {
  const { t, language } = useLanguage()
  const router = useRouter()
  const [tasks, setTasks] = useState(initialTasks)
  const [filter, setFilter] = useState<Filter>('todo')
  const [layout, setLayout] = useState<Layout>('list')
  const [query, setQuery] = useState('')
  const [priority, setPriority] = useState<TaskPriority | null>(null)
  /** Just ticked or dated: stays in the list shown, to be seen and undone, until the filter changes. */
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set())
  /** Task whose panel is open, as it was then: it stays in its place until the panel closes. */
  const [editing, setEditing] = useState<NoteTask | null>(null)
  const today = localDayKey(new Date())
  const number = new Intl.NumberFormat(language)

  const refresh = useCallback(async () => {
    try {
      setTasks(await getTasks())
    } catch {
      // Offline: the list already shown stays.
    }
  }, [])

  // "Back" from a note shows the page as it was left, and a task may change in another tab.
  useEffect(() => {
    void refresh()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  const changeTask = async (task: NoteTask, edit: TaskEdit) => {
    const key = taskKey(task)
    setKept((current) => new Set(current).add(key))
    setTasks((current) => current.map((it) => (taskKey(it) === key ? { ...it, ...edit } : it)))
    try {
      const { noteId, index, text } = task
      const result = await updateTask({ noteId, index, text, edit })
      if (result.ok) return
      toast.info(t('tasks.noteChanged'))
    } catch {
      toast.error(t('general.error'))
    }
    await refresh()
  }

  const showFilter = (next: Filter) => {
    setFilter(next)
    setKept(new Set())
  }

  const found = useMemo(() => {
    const words = query.trim().toLocaleLowerCase(language)
    return tasks.filter(
      (task) =>
        (!priority || task.priority === priority) &&
        (!words ||
          task.text.toLocaleLowerCase(language).includes(words) ||
          (task.noteTitle ?? '').toLocaleLowerCase(language).includes(words)),
    )
  }, [tasks, query, priority, language])
  const shown = found.filter(
    (task) => kept.has(taskKey(task)) || matchesFilter(task, filter, today),
  )
  const groups: Array<[GroupKey | null, NoteTask[]]> =
    filter === 'done'
      ? [[null, shown]]
      : groupByDeadline(shown, today, (task) =>
          editing && taskKey(editing) === taskKey(task) ? editing : task,
        )

  const itemsByDay = useMemo(() => {
    const map = new Map<string, MonthCalendarItem[]>()
    for (const task of found) {
      if (!task.due) continue
      const item = {
        id: taskKey(task),
        label: task.text,
        done: task.checked,
        onOpen: () => router.push(taskPath(task)),
      }
      map.set(task.due, [...(map.get(task.due) ?? []), item])
    }
    return map
  }, [found, router])

  const priorityLabel = (value: TaskPriority | null) =>
    value ? t(`tasks.priorities.${value}`) : t('tasks.anyPriority')

  // A filter with nothing in it shows no figure.
  const countOf = (value: (typeof FILTERS)[number]) =>
    tasks.filter((task) => matchesFilter(task, value, today)).length

  return (
    <div className="flex min-h-full flex-col bg-background pb-20">
      <ViewHeader title={t('tasks.title')} description={t('tasks.description')} width="wide">
        {tasks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {layout === 'list' && (
              <div
                role="group"
                aria-label={t('tasks.filtersLabel')}
                className={cn(segmentedTrackClass, 'max-w-full overflow-x-auto')}
              >
                {FILTERS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={filter === value}
                    onClick={() => showFilter(value)}
                    className={cn(segmentClass(filter === value), 'shrink-0')}
                  >
                    {t(`tasks.filters.${value}`)}
                    {countOf(value) > 0 && (
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {number.format(countOf(value))}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
            <div className="relative min-w-40 flex-1">
              <Search
                className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint-foreground"
                aria-hidden
              />
              <Input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('tasks.search')}
                aria-label={t('tasks.search')}
                className="h-8 bg-background ps-8 text-[13px]"
              />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Flag
                    className={cn('size-3.5', priority && PRIORITY_TONE[priority])}
                    aria-hidden
                  />
                  {/* Phones: the flag alone until a priority is chosen, so the row keeps one line. */}
                  <span className={cn(!priority && 'max-sm:sr-only')}>
                    {priorityLabel(priority)}
                  </span>
                  <ChevronDown className="size-3.5" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {[null, ...TASK_PRIORITIES].map((value) => (
                  <DropdownMenuItem key={value ?? 'any'} onSelect={() => setPriority(value)}>
                    <Flag
                      className={cn('size-3.5', value ? PRIORITY_TONE[value] : 'invisible')}
                      aria-hidden
                    />
                    <span className="flex-1">{priorityLabel(value)}</span>
                    {priority === value && <Check className="size-3.5" aria-hidden />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <div role="group" aria-label={t('notebookView.views')} className={segmentedTrackClass}>
              {LAYOUTS.map(([value, Icon]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={layout === value}
                  aria-label={t(`tasks.layouts.${value}`)}
                  title={t(`tasks.layouts.${value}`)}
                  onClick={() => setLayout(value)}
                  className={segmentClass(layout === value)}
                >
                  <Icon className="size-4" aria-hidden />
                </button>
              ))}
            </div>
          </div>
        )}
      </ViewHeader>

      <ViewFrame width="wide">
        {tasks.length === 0 ? (
          <ViewEmpty
            icon={<ListTodo aria-hidden />}
            title={t('tasks.emptyTitle')}
            description={t('tasks.emptyHint', { command: t('richTextEditor.slashTodo') })}
          />
        ) : layout === 'calendar' ? (
          <MonthCalendar itemsByDay={itemsByDay} />
        ) : shown.length === 0 ? (
          <p className="border-t border-border py-10 text-sm text-muted-foreground">
            {t('tasks.nothingHere')}
          </p>
        ) : (
          <div className="space-y-8">
            {groups.map(([group, groupTasks]) => (
              <section key={group ?? 'done'} aria-label={t(`tasks.groups.${group ?? 'done'}`)}>
                {group && (
                  <h2 className="flex items-center gap-2 pb-2 text-[13px] font-medium text-foreground">
                    {t(`tasks.groups.${group}`)}
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      {number.format(groupTasks.length)}
                    </span>
                  </h2>
                )}
                <ul className="border-t border-border">
                  {groupTasks.map((task) => (
                    <TaskRow
                      key={taskKey(task)}
                      task={task}
                      overdue={isOverdue(task, today)}
                      editing={editing !== null && taskKey(editing) === taskKey(task)}
                      onEditingChange={(open) => setEditing(open ? task : null)}
                      onChange={(edit) => void changeTask(task, edit)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </ViewFrame>
    </div>
  )
}

function TaskRow({
  task,
  overdue,
  editing,
  onEditingChange,
  onChange,
}: {
  task: NoteTask
  overdue: boolean
  /** The date and priority panel is open. */
  editing: boolean
  onEditingChange: (open: boolean) => void
  onChange: (edit: TaskEdit) => void
}) {
  const { t, language } = useLanguage()
  const { notebooks } = useNotebooks()
  const noteTitle = task.noteTitle?.trim() || t('notes.untitled')
  const hasDetails = Boolean(task.due || task.priority)
  const summary = (
    <>
      {task.priority && (
        <Flag
          role="img"
          className={cn('size-3.5', PRIORITY_TONE[task.priority])}
          aria-label={t('tasks.priorityIs', { priority: t(`tasks.priorities.${task.priority}`) })}
        />
      )}
      {task.due && (
        <span className={cn('tabular-nums', overdue && 'text-destructive')}>
          {formatDueDay(task.due, language, t('time.tomorrow'))}
        </span>
      )}
    </>
  )

  return (
    <li className="group flex items-start gap-3 border-b border-border py-2.5">
      <Checkbox
        checked={task.checked}
        disabled={!task.canEdit}
        onCheckedChange={(checked) => onChange({ checked: checked === true })}
        aria-label={task.text}
        className="mt-0.5 size-[18px] rounded-[5px]"
      />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'break-words text-sm text-foreground [overflow-wrap:anywhere]',
            task.checked && 'text-muted-foreground line-through',
          )}
        >
          <bdi>{task.text}</bdi>
        </p>
        <Link
          href={taskPath(task)}
          title={t('tasks.openNote', { title: noteTitle })}
          className="mt-0.5 inline-flex max-w-full items-center gap-1.5 rounded-sm text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {task.shared ? (
            <Users role="img" className="size-3 shrink-0" aria-label={t('sidebar.sharedWithMe')} />
          ) : (
            <span
              aria-hidden
              className="size-[7px] shrink-0 rounded-[2px]"
              style={{ backgroundColor: notebookHueFor(notebooks, task.notebookId).solid }}
            />
          )}
          <span className="truncate" dir="auto">
            {noteTitle}
          </span>
        </Link>
      </div>
      {task.canEdit && task.hasDetails ? (
        <Popover open={editing} onOpenChange={onEditingChange}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={hasDetails ? undefined : t('tasks.editDetails')}
              title={t('tasks.editDetails')}
              className={cn(
                '-mt-1 inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-[opacity,background-color,color] duration-150 hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:opacity-100 motion-reduce:transition-none',
                !hasDetails && 'opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100',
              )}
            >
              {hasDetails ? summary : <CalendarPlus className="size-4" aria-hidden />}
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-auto max-w-[calc(100vw-2rem)]">
            <TaskDetailsForm due={task.due} priority={task.priority} onChange={onChange} />
          </PopoverContent>
        </Popover>
      ) : hasDetails ? (
        <span className="-mt-1 inline-flex h-7 shrink-0 items-center gap-1.5 px-2 text-xs text-muted-foreground">
          {summary}
        </span>
      ) : null}
    </li>
  )
}
