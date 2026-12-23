export const TASK_PRIORITIES = ['high', 'medium', 'low'] as const
export type TaskPriority = (typeof TASK_PRIORITIES)[number]

export interface TaskDetails {
  /** Day of the deadline, `YYYY-MM-DD`: a day, not a moment (no time zone). */
  due: string | null
  priority: TaskPriority | null
}

export type TaskEdit = Partial<TaskDetails> & { checked?: boolean }

/** A task inside its note: its rank among the note's tasks, and its text to recognise it. */
export interface TaskRef {
  index: number
  text: string
}

export interface ParsedTask extends TaskRef, TaskDetails {
  checked: boolean
}

export interface NoteTask extends ParsedTask {
  noteId: string
  noteTitle: string | null
  notebookId: string | null
  /** Someone else's note, shared with the user. */
  shared: boolean
  canEdit: boolean
  /** Old check-list notes only hold a text and a tick: no date or priority. */
  hasDetails: boolean
}

export function parseDueDay(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  // `2026-02-31` rolls over to March: refused.
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null
}

export function parseTaskPriority(value: unknown): TaskPriority | null {
  return TASK_PRIORITIES.find((priority) => priority === value) ?? null
}
