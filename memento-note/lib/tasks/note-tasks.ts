import { load } from 'cheerio'
import type { CheckItem } from '@/lib/types'
import { parseDayKey } from '@/lib/utils/format-localized-date'
import {
  parseTaskPriority,
  type ParsedTask,
  type TaskEdit,
  type TaskPriority,
  type TaskRef,
} from './types'

export type TaskNoteKind = 'richtext' | 'markdown' | 'checklist'

type Range = { start: number; end: number }

/* ── Rich text: <li data-type="taskItem" data-checked data-due data-priority> ── */

interface HtmlTask extends ParsedTask {
  /** Where the opening tags are in the source, so that nothing else of the note is rewritten. */
  itemTag: Range
  boxTag: Range | null
}

function startTagOf(node: unknown): Range | null {
  const location = (
    node as {
      sourceCodeLocation?: { startTag?: { startOffset: number; endOffset: number } } & {
        startOffset: number
        endOffset: number
      }
    }
  )?.sourceCodeLocation
  if (!location) return null
  const { startOffset, endOffset } = location.startTag ?? location
  return { start: startOffset, end: endOffset }
}

function parseHtmlTasks(html: string): HtmlTask[] {
  if (!html.includes('taskItem')) return []
  const $ = load(html, { sourceCodeLocationInfo: true }, false)
  const tasks: HtmlTask[] = []
  $('li[data-type="taskItem"]').each((_, element) => {
    const itemTag = startTagOf(element)
    if (!itemTag) return
    const item = $(element)
    const body = item.children('div').first()
    const holder = body.length ? body : item
    const paragraph = holder.children('p').first()
    // The task's own text, without its sub-tasks.
    const text = paragraph.length
      ? paragraph.text()
      : holder.clone().children('ul, ol, label').remove().end().text()
    const checked = item.attr('data-checked')
    tasks.push({
      index: tasks.length,
      text: text.replace(/\s+/g, ' ').trim(),
      checked: checked === 'true' || checked === '',
      due: parseDayKey(item.attr('data-due')),
      priority: parseTaskPriority(item.attr('data-priority')),
      itemTag,
      boxTag: startTagOf(item.children('label').find('input[type="checkbox"]').get(0)),
    })
  })
  return tasks
}

function setAttribute(tag: string, name: string, value: string | null): string {
  const without = tag.replace(new RegExp(`\\s${name}(?:="[^"]*"|='[^']*'|(?=[\\s/>]))`, 'i'), '')
  return value === null ? without : without.replace(/\s*\/?>$/, ` ${name}="${value}">`)
}

function editHtmlTask(html: string, task: HtmlTask, edit: TaskEdit): string {
  let itemTag = html.slice(task.itemTag.start, task.itemTag.end)
  if (edit.checked !== undefined) {
    itemTag = setAttribute(itemTag, 'data-checked', String(edit.checked))
  }
  if (edit.due !== undefined) itemTag = setAttribute(itemTag, 'data-due', edit.due)
  if (edit.priority !== undefined) itemTag = setAttribute(itemTag, 'data-priority', edit.priority)

  let next = html
  // The box comes after the item's tag: written first, so that the item's position stays valid.
  if (edit.checked !== undefined && task.boxTag) {
    const { start, end } = task.boxTag
    const box = setAttribute(next.slice(start, end), 'checked', edit.checked ? 'checked' : null)
    next = next.slice(0, start) + box + next.slice(end)
  }
  return next.slice(0, task.itemTag.start) + itemTag + next.slice(task.itemTag.end)
}

/* ── Markdown: `- [ ] text`, with the marks Obsidian users know (📅 2026-12-31 ⏫) ── */

const MD_TASK = /^(\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\]\s+)(.*)$/
const MD_DUE = /\s*📅\uFE0F?\s*(\d{4}-\d{2}-\d{2})/u
const MD_PRIORITY = /\s*(🔺|⏫|🔼|🔽|⏬)\uFE0F?/u
const PRIORITY_OF_MARK: Record<string, TaskPriority> = {
  '🔺': 'high',
  '⏫': 'high',
  '🔼': 'medium',
  '🔽': 'low',
  '⏬': 'low',
}
const MARK_OF_PRIORITY: Record<TaskPriority, string> = { high: '⏫', medium: '🔼', low: '🔽' }

interface MarkdownTask extends ParsedTask {
  line: number
}

function parseMarkdownTasks(markdown: string): MarkdownTask[] {
  const tasks: MarkdownTask[] = []
  let fence: string | null = null
  markdown.split('\n').forEach((raw, line) => {
    const mark = raw.match(/^\s*(```+|~~~+)/)?.[1]
    if (mark) {
      if (fence === null) fence = mark
      else if (mark.startsWith(fence)) fence = null
      return
    }
    if (fence !== null) return
    const match = raw.replace(/\r$/, '').match(MD_TASK)
    if (!match) return
    const [, , box, , rest] = match
    tasks.push({
      index: tasks.length,
      line,
      text: rest
        .replace(MD_DUE, '')
        .replace(MD_PRIORITY, '')
        .replace(/(\*\*|__|`)/g, '')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .trim(),
      checked: box !== ' ',
      due: parseDayKey(rest.match(MD_DUE)?.[1]),
      priority: PRIORITY_OF_MARK[rest.match(MD_PRIORITY)?.[1] ?? ''] ?? null,
    })
  })
  return tasks
}

function editMarkdownTask(markdown: string, task: MarkdownTask, edit: TaskEdit): string {
  const lines = markdown.split('\n')
  const eol = lines[task.line].endsWith('\r') ? '\r' : ''
  const [, before, box, after, rest] = lines[task.line].replace(/\r$/, '').match(MD_TASK)!
  const nextBox = edit.checked === undefined ? box : edit.checked ? 'x' : ' '
  let text = rest
  if (edit.priority !== undefined) {
    text = text.replace(MD_PRIORITY, '').trimEnd()
    if (edit.priority) text += ` ${MARK_OF_PRIORITY[edit.priority]}`
  }
  if (edit.due !== undefined) {
    text = text.replace(MD_DUE, '').trimEnd()
    if (edit.due) text += ` 📅 ${edit.due}`
  }
  lines[task.line] = `${before}${nextBox}${after}${text}${eol}`
  return lines.join('\n')
}

/* ── Common entry points ── */

export interface TaskNote {
  kind: TaskNoteKind
  content: string
  checkItems: CheckItem[] | null
}

function parseCheckItems(items: CheckItem[] | null): ParsedTask[] {
  return (items ?? []).map((item, index) => ({
    index,
    text: item.text.trim(),
    checked: item.checked,
    due: null,
    priority: null,
  }))
}

export function extractTasks(note: TaskNote): ParsedTask[] {
  const tasks: ParsedTask[] =
    note.kind === 'checklist'
      ? parseCheckItems(note.checkItems)
      : note.kind === 'markdown'
        ? parseMarkdownTasks(note.content)
        : parseHtmlTasks(note.content)
  // Empty lines of a list are not tasks yet; the others keep their rank in the note.
  return tasks
    .filter((task) => task.text)
    .map(({ index, text, checked, due, priority }) => ({ index, text, checked, due, priority }))
}

/** The task the user saw: same rank and text, else the only one left with this text. */
function findTask<T extends ParsedTask>(tasks: T[], ref: TaskRef): T | null {
  if (tasks[ref.index]?.text === ref.text) return tasks[ref.index]
  const sameText = tasks.filter((task) => task.text === ref.text)
  return sameText.length === 1 ? sameText[0] : null
}

/** What to save for this change, or null when the task is no longer in the note. */
export function editTask(
  note: TaskNote,
  ref: TaskRef,
  edit: TaskEdit,
): { content: string } | { checkItems: CheckItem[] } | null {
  if (note.kind === 'checklist') {
    const task = findTask(parseCheckItems(note.checkItems), ref)
    if (!task) return null
    return {
      checkItems: (note.checkItems ?? []).map((item, index) =>
        index === task.index ? { ...item, checked: edit.checked ?? item.checked } : item,
      ),
    }
  }
  if (note.kind === 'markdown') {
    const task = findTask(parseMarkdownTasks(note.content), ref)
    return task && { content: editMarkdownTask(note.content, task, edit) }
  }
  const task = findTask(parseHtmlTasks(note.content), ref)
  return task && { content: editHtmlTask(note.content, task, edit) }
}
