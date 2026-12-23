import { NextRequest, NextResponse } from 'next/server'
import { parseDayKey } from '@/lib/utils/format-localized-date'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { revalidatePath } from 'next/cache'
import { randomUUID } from 'crypto'
import { refuseDemoUpload } from '@/lib/demo/restrictions'

function parseDate(v: unknown): Date | null {
  if (!v) return null
  const d = new Date(v as string)
  return isNaN(d.getTime()) ? null : d
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }
    const refused = await refuseDemoUpload(req, session.user.id)
    if (refused) return refused

    const userId = session.user.id
    const formData = await req.formData()
    const file = formData.get('file') as File

    if (!file) {
      return NextResponse.json({ success: false, error: 'No file provided' }, { status: 400 })
    }

    const text = await file.text()
    let importData: any

    try {
      importData = JSON.parse(text)
    } catch {
      return NextResponse.json({ success: false, error: 'Invalid JSON file' }, { status: 400 })
    }

    if (!importData.data || !importData.data.notes) {
      return NextResponse.json({ success: false, error: 'Invalid import format' }, { status: 400 })
    }

    const stats = { notes: 0, labels: 0, notebooks: 0, skipped: 0 }

    // IDs in the file are untrusted: an ID already owned by another account must never be
    // upserted (that would overwrite their data). Such rows get a fresh ID, and references
    // are remapped. References to notebooks neither imported nor owned are dropped.
    const fileNotebooks: any[] = importData.data.notebooks ?? []
    const fileLabels: any[] = importData.data.labels ?? []
    const fileNotes: any[] = importData.data.notes ?? []
    const strIds = (rows: any[]) =>
      rows.map((r) => r?.id).filter((id): id is string => typeof id === 'string')
    const remapForeign = async (
      find: (ids: string[]) => Promise<{ id: string }[]>,
      ids: string[],
    ) => new Map((await find(ids)).map((r) => [r.id, randomUUID()] as const))

    const notebookIdMap = await remapForeign(
      (ids) =>
        prisma.notebook.findMany({
          where: { id: { in: ids }, NOT: { userId } },
          select: { id: true },
        }),
      strIds(fileNotebooks),
    )
    const labelIdMap = await remapForeign(
      (ids) =>
        prisma.label.findMany({
          where: { id: { in: ids }, NOT: { userId } },
          select: { id: true },
        }),
      strIds(fileLabels),
    )
    const noteIdMap = await remapForeign(
      (ids) =>
        prisma.note.findMany({ where: { id: { in: ids }, NOT: { userId } }, select: { id: true } }),
      strIds(fileNotes),
    )
    const importedNotebookIds = new Set(strIds(fileNotebooks))
    const referencedNotebookIds = [
      ...new Set(
        [
          ...fileNotebooks.map((nb) => nb?.parentId),
          ...fileLabels.map((lb) => lb?.notebookId),
          ...fileNotes.map((n) => n?.notebookId),
        ].filter((id): id is string => typeof id === 'string'),
      ),
    ]
    const ownedNotebookIds = new Set(
      (
        await prisma.notebook.findMany({
          where: { id: { in: referencedNotebookIds }, userId },
          select: { id: true },
        })
      ).map((nb) => nb.id),
    )
    const resolveNotebookId = (id: unknown): string | null => {
      if (typeof id !== 'string') return null
      if (notebookIdMap.has(id)) return notebookIdMap.get(id)!
      return importedNotebookIds.has(id) || ownedNotebookIds.has(id) ? id : null
    }

    // 1. Notebooks — parents first, preserve original IDs
    if (importData.data.notebooks?.length) {
      const sorted = [...importData.data.notebooks].sort((a: any, b: any) => {
        if (!a.parentId && b.parentId) return -1
        if (a.parentId && !b.parentId) return 1
        return 0
      })

      for (const nb of sorted) {
        try {
          const notebookId = notebookIdMap.get(nb.id) ?? nb.id
          await prisma.notebook.upsert({
            where: { id: notebookId },
            update: {
              name: nb.name,
              icon: nb.icon ?? null,
              color: nb.color ?? null,
              order: nb.order ?? 0,
              parentId: resolveNotebookId(nb.parentId),
              trashedAt: parseDate(nb.trashedAt),
              updatedAt: new Date(),
            },
            create: {
              id: notebookId,
              name: nb.name,
              icon: nb.icon ?? null,
              color: nb.color ?? null,
              order: nb.order ?? 0,
              parentId: resolveNotebookId(nb.parentId),
              trashedAt: parseDate(nb.trashedAt),
              userId,
              createdAt: parseDate(nb.createdAt) ?? new Date(),
              updatedAt: parseDate(nb.updatedAt) ?? new Date(),
            },
          })
          stats.notebooks++
        } catch (e: any) {
          if (e.code === 'P2002') {
            // unique constraint — try with new ID
            const parentId = resolveNotebookId(nb.parentId)
            await prisma.notebook.create({
              data: {
                name: nb.name,
                icon: nb.icon ?? null,
                color: nb.color ?? null,
                order: nb.order ?? 0,
                parentId,
                trashedAt: parseDate(nb.trashedAt),
                userId,
                createdAt: parseDate(nb.createdAt) ?? new Date(),
                updatedAt: parseDate(nb.updatedAt) ?? new Date(),
              },
            })
            stats.notebooks++
          } else {
            stats.skipped++
          }
        }
      }
    }

    // 2. Labels — preserve original IDs
    if (importData.data.labels?.length) {
      for (const lb of importData.data.labels) {
        try {
          const labelId = labelIdMap.get(lb.id) ?? lb.id
          await prisma.label.upsert({
            where: { id: labelId },
            update: {
              name: lb.name,
              color: lb.color ?? null,
              notebookId: resolveNotebookId(lb.notebookId),
              type: lb.type ?? 'user',
            },
            create: {
              id: labelId,
              name: lb.name,
              color: lb.color ?? null,
              notebookId: resolveNotebookId(lb.notebookId),
              type: lb.type ?? 'user',
              userId,
              createdAt: parseDate(lb.createdAt) ?? new Date(),
              updatedAt: parseDate(lb.updatedAt) ?? new Date(),
            },
          })
          stats.labels++
        } catch {
          stats.skipped++
        }
      }
    }

    // 3. Notes — preserve original IDs
    if (importData.data.notes?.length) {
      // One note per day in the journal: an entry already written here keeps its day.
      const journalDays = new Map<string | null, string>(
        (
          await prisma.note.findMany({
            where: { userId, journalDay: { not: null } },
            select: { id: true, journalDay: true },
          })
        ).map((note) => [note.journalDay, note.id]),
      )
      for (const n of importData.data.notes) {
        try {
          const noteId = noteIdMap.get(n.id) ?? n.id
          const day = parseDayKey(n.journalDay)
          const journalDay = (journalDays.get(day) ?? noteId) === noteId ? day : null
          if (journalDay) journalDays.set(journalDay, noteId)
          const labelIds: string[] = (n.labelIds || []).map(
            (id: string) => labelIdMap.get(id) ?? id,
          )
          const validLabelIds = labelIds.length
            ? await prisma.label
                .findMany({
                  where: { id: { in: labelIds }, userId },
                  select: { id: true },
                })
                .then((ls) => ls.map((l) => l.id))
            : []

          await prisma.note.upsert({
            where: { id: noteId },
            update: {
              title: n.title || 'Untitled',
              content: n.content || '',
              color: n.color || 'default',
              isPinned: n.isPinned ?? false,
              isArchived: n.isArchived ?? false,
              type: n.type || 'richtext',
              order: n.order ?? 0,
              isMarkdown: n.isMarkdown ?? false,
              size: n.size || 'small',
              autoGenerated: n.autoGenerated ?? false,
              historyEnabled: n.historyEnabled ?? true,
              checkItems: n.checkItems ?? undefined,
              images: n.images ?? undefined,
              links: n.links ?? undefined,
              trashedAt: parseDate(n.trashedAt),
              notebookId: resolveNotebookId(n.notebookId),
              journalDay: n.journalDay === undefined ? undefined : journalDay,
              contentUpdatedAt: parseDate(n.contentUpdatedAt) ?? undefined,
              updatedAt: new Date(),
              labelRelations: {
                set: validLabelIds.map((id) => ({ id })),
              },
            },
            create: {
              id: noteId,
              title: n.title || 'Untitled',
              content: n.content || '',
              color: n.color || 'default',
              isPinned: n.isPinned ?? false,
              isArchived: n.isArchived ?? false,
              type: n.type || 'richtext',
              order: n.order ?? 0,
              isMarkdown: n.isMarkdown ?? false,
              size: n.size || 'small',
              autoGenerated: n.autoGenerated ?? false,
              historyEnabled: n.historyEnabled ?? true,
              checkItems: n.checkItems ?? undefined,
              images: n.images ?? undefined,
              links: n.links ?? undefined,
              trashedAt: parseDate(n.trashedAt),
              notebookId: resolveNotebookId(n.notebookId),
              journalDay,
              userId,
              createdAt: parseDate(n.createdAt) ?? new Date(),
              updatedAt: parseDate(n.updatedAt) ?? new Date(),
              contentUpdatedAt: parseDate(n.contentUpdatedAt) ?? undefined,
              labelRelations: {
                connect: validLabelIds.map((id) => ({ id })),
              },
            },
          })
          stats.notes++
        } catch (e: any) {
          if (e.code === 'P2002') {
            await prisma.note.create({
              data: {
                title: n.title || 'Untitled',
                content: n.content || '',
                color: n.color || 'default',
                isPinned: n.isPinned ?? false,
                isArchived: n.isArchived ?? false,
                type: n.type || 'richtext',
                order: n.order ?? 0,
                isMarkdown: n.isMarkdown ?? false,
                size: n.size || 'small',
                notebookId: resolveNotebookId(n.notebookId),
                userId,
                createdAt: parseDate(n.createdAt) ?? new Date(),
                updatedAt: parseDate(n.updatedAt) ?? new Date(),
                contentUpdatedAt: parseDate(n.contentUpdatedAt) ?? undefined,
              },
            })
            stats.notes++
          } else {
            stats.skipped++
          }
        }
      }
    }

    revalidatePath('/home')
    revalidatePath('/settings/data')

    return NextResponse.json({ success: true, ...stats })
  } catch (error) {
    console.error('Import error:', error)
    return NextResponse.json({ success: false, error: 'Failed to import notes' }, { status: 500 })
  }
}
