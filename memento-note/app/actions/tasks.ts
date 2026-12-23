'use server'

import { z } from 'zod'
import type { Prisma } from '@prisma/client'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { parseNote } from '@/lib/utils'
import { saveNoteFromEditor } from '@/app/actions/notes'
import { editTask, extractTasks, type TaskNote } from '@/lib/tasks/note-tasks'
import { TASK_PRIORITIES, type NoteTask } from '@/lib/tasks/types'
import { parseDayKey } from '@/lib/utils/format-localized-date'

const TASK_NOTE_SELECT = {
  id: true,
  title: true,
  type: true,
  isMarkdown: true,
  content: true,
  checkItems: true,
  notebookId: true,
  userId: true,
  contentUpdatedAt: true,
} satisfies Prisma.NoteSelect

function toTaskNote(row: Prisma.NoteGetPayload<{ select: typeof TASK_NOTE_SELECT }>): TaskNote {
  const { type, checkItems } = parseNote(row)
  // `content` as stored, not as parseNote rewrites it: the edit is saved back.
  return {
    kind: type === 'checklist' || type === 'markdown' ? type : 'richtext',
    content: row.content,
    checkItems,
  }
}

/** Notes the user can open, their own or shared with them, outside the archive and the trash. */
function readableBy(userId: string): Prisma.NoteWhereInput {
  return {
    trashedAt: null,
    isArchived: false,
    OR: [{ userId }, { shares: { some: { userId, status: 'accepted' } } }],
  }
}

/** Every task of every note, the notes changed last first. */
export async function getTasks(): Promise<NoteTask[]> {
  const session = await auth()
  if (!session?.user?.id) return []
  const userId = session.user.id

  const rows = await prisma.note.findMany({
    where: {
      AND: [
        readableBy(userId),
        {
          OR: [
            { content: { contains: 'data-type="taskItem"' } },
            { type: 'checklist' },
            {
              AND: [
                { OR: [{ type: 'markdown' }, { isMarkdown: true }] },
                {
                  OR: [
                    { content: { contains: '[ ] ' } },
                    { content: { contains: '[x] ', mode: 'insensitive' } },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    select: {
      ...TASK_NOTE_SELECT,
      shares: { where: { userId, status: 'accepted' }, select: { permission: true } },
    },
    orderBy: { contentUpdatedAt: 'desc' },
  })

  return rows.flatMap((row) => {
    const note = toTaskNote(row)
    const shared = row.userId !== userId
    return extractTasks(note).map((task) => ({
      ...task,
      noteId: row.id,
      noteTitle: row.title,
      notebookId: shared ? null : row.notebookId,
      shared,
      canEdit: !shared || row.shares[0]?.permission === 'edit',
      hasDetails: note.kind !== 'checklist',
    }))
  })
}

const UpdateTaskSchema = z.object({
  noteId: z.string().min(1).max(100),
  index: z.number().int().min(0),
  text: z.string(),
  edit: z
    .object({
      checked: z.boolean().optional(),
      due: z
        .string()
        .nullable()
        .refine((value) => value === null || parseDayKey(value) !== null)
        .optional(),
      priority: z.enum(TASK_PRIORITIES).nullable().optional(),
    })
    .strict(),
})

/** Changes one task in its note. `changed`: the note was edited meanwhile, the list is out of date. */
export async function updateTask(
  input: z.infer<typeof UpdateTaskSchema>,
): Promise<{ ok: true } | { ok: false; reason: 'changed' }> {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')
  const { noteId, index, text, edit } = UpdateTaskSchema.parse(input)

  const row = await prisma.note.findFirst({
    where: { AND: [{ id: noteId }, readableBy(session.user.id)] },
    select: TASK_NOTE_SELECT,
  })
  const change = row && editTask(toTaskNote(row), { index, text }, edit)
  if (!change) return { ok: false, reason: 'changed' }

  // Saved like an edit in the note: rights on a shared note, versions, search, open tabs warned.
  const saved = await saveNoteFromEditor(noteId, change, row.contentUpdatedAt.toISOString(), {
    skipRevalidation: true,
  })
  return saved.ok ? { ok: true } : { ok: false, reason: 'changed' }
}
