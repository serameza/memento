'use server'

import { revalidatePath } from 'next/cache'
import prisma from '@/lib/prisma'
import { Note, CheckItem, NoteType } from '@/lib/types'
import { auth } from '@/auth'
import { parseNote } from '@/lib/utils'
import { scheduleNoteReindex, reindexNoteNow } from '@/lib/embeddings'
import { syncNoteLinksForNote } from '@/lib/notes/sync-note-links'
import { getConfigNumber } from '@/lib/config'
import { contextualAutoTagService } from '@/lib/ai/services/contextual-auto-tag.service'
import { semanticSearchService } from '@/lib/ai/services/semantic-search.service'
import { getAISettings } from '@/app/actions/ai-settings'
import {
  createNoteHistorySnapshot,
  getNoteHistoryMode,
  shouldCaptureHistorySnapshot,
  shouldCreateAutoSnapshot,
} from '@/lib/note-history'
import { NOTE_LIST_SELECT } from '@/lib/note-select'
import { z } from 'zod'
import { syncNoteLabels } from '@/lib/notes/sync-note-labels'
import { pickSharedEditFields, sharedNoteFlags } from '@/lib/notes/share-access'

function stripNullBytes(str: string | null | undefined): string | null {
  if (str === null || str === undefined) return null
  return str.replace(/\u0000/g, '')
}

async function ensureSessionUserExists(sessionUser: {
  id: string
  email?: string | null
  name?: string | null
}) {
  const fallbackEmail = `user-${sessionUser.id}@local.memento`
  const safeEmail = sessionUser.email || fallbackEmail

  await prisma.user.upsert({
    where: { id: sessionUser.id },
    update: {
      ...(sessionUser.email ? { email: sessionUser.email } : {}),
      ...(sessionUser.name !== undefined ? { name: sessionUser.name } : {}),
    },
    create: {
      id: sessionUser.id,
      email: safeEmail,
      name: sessionUser.name || null,
    },
  })
}

/** After a move through the API, re-attach the note's labels to its new notebook. */
export async function reconcileLabelsAfterNoteMove(noteId: string, newNotebookId: string | null) {
  const session = await auth()
  if (!session?.user?.id) return
  const note = await prisma.note.findFirst({
    where: { id: noteId, userId: session.user.id },
    select: { labels: true },
  })
  if (!note) return
  if (newNotebookId) {
    // Server actions are public endpoints: the target notebook must belong to the caller.
    const owned = await prisma.notebook.findFirst({
      where: { id: newNotebookId, userId: session.user.id },
      select: { id: true },
    })
    if (!owned) return
  }
  let labels: string[] = []
  if (note.labels) {
    try {
      const raw = JSON.parse(note.labels) as unknown
      if (Array.isArray(raw)) {
        labels = raw.filter((x): x is string => typeof x === 'string')
      }
    } catch {
      // unreadable labels: the note keeps none
    }
  }
  await syncNoteLabels(noteId, labels, newNotebookId, session.user.id)
}

// Get notes with reminders (upcoming, overdue, done)
export async function getNotesWithReminders() {
  const session = await auth()
  if (!session?.user?.id) return []

  try {
    const notes = await prisma.note.findMany({
      where: {
        userId: session.user.id,
        trashedAt: null,
        isArchived: false,
        reminder: { not: null },
      },
      select: NOTE_LIST_SELECT,
      orderBy: { reminder: 'asc' },
    })

    return notes.map(parseNote)
  } catch (error) {
    console.error('Error fetching notes with reminders:', error)
    return []
  }
}

// Mark a reminder as done / undone
export async function toggleReminderDone(noteId: string, done: boolean) {
  const session = await auth()
  if (!session?.user?.id) return { error: 'Unauthorized' }

  try {
    await prisma.note.update({
      where: { id: noteId, userId: session.user.id },
      data: { isReminderDone: done },
    })
    revalidatePath('/reminders')
    return { success: true }
  } catch (error) {
    console.error('Error toggling reminder done:', error)
    return { error: 'Failed to update reminder' }
  }
}

// Get archived notes only
export async function getArchivedNotes() {
  const session = await auth()
  if (!session?.user?.id) return []

  try {
    const notes = await prisma.note.findMany({
      where: {
        userId: session.user.id,
        isArchived: true,
        trashedAt: null,
      },
      select: NOTE_LIST_SELECT,
      orderBy: { updatedAt: 'desc' },
    })

    return notes.map(parseNote)
  } catch (error) {
    console.error('Error fetching archived notes:', error)
    return []
  }
}

// Unified hybrid search — always uses FTS + pgvector with RRF fusion.
// Supports contextual search within notebook (IA5).
export async function searchNotes(
  query: string,
  _useSemantic: boolean = true,
  notebookId?: string,
) {
  const session = await auth()
  if (!session?.user?.id) return []

  try {
    if (!query || !query.trim()) {
      return await getAllNotes()
    }

    const results = await semanticSearchService.searchAsUser(session.user.id, query, {
      limit: 50,
      threshold: 0.25,
      notebookId,
    })

    const noteIds = results.map((r) => r.noteId)
    const notes = await prisma.note.findMany({
      where: {
        id: { in: noteIds },
        userId: session.user.id,
        isArchived: false,
        trashedAt: null,
      },
      select: NOTE_LIST_SELECT,
    })

    const orderMap = new Map(results.map((r, i) => [r.noteId, i]))
    const parsed = notes.map(parseNote)

    parsed.sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999))

    if (parsed.length > 0) {
      const topResult = results[0]
      if (topResult) {
        parsed[0].matchType = topResult.matchType
        parsed[0].searchScore = topResult.score
      }
    }

    return parsed
  } catch (error) {
    console.error('Search error:', error)
    return []
  }
}

// Create a new note
export async function createNote(data: {
  title?: string
  content: string
  color?: string
  type?: NoteType
  checkItems?: CheckItem[]
  labels?: string[]
  images?: string[]
  links?: any[]
  isArchived?: boolean
  reminder?: Date | null
  isMarkdown?: boolean
  size?: 'small' | 'medium' | 'large'
  autoGenerated?: boolean
  aiProvider?: string
  notebookId?: string | undefined
  skipRevalidation?: boolean
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  if (data.notebookId) {
    const ownsNotebook = await prisma.notebook.findFirst({
      where: { id: data.notebookId, userId: session.user.id },
      select: { id: true },
    })
    if (!ownsNotebook) throw new Error('Notebook not found')
  }

  try {
    // Defensive guard: after DB reset/migration, auth session can exist while User row is missing.
    // Recreate user row to avoid Note_userId_fkey failures.
    await ensureSessionUserExists({
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
    })

    // Save note to DB immediately (fast!) — AI operations run in background after
    const note = await prisma.note.create({
      data: {
        userId: session.user.id,
        title: stripNullBytes(data.title) || null,
        content: stripNullBytes(data.content) || '',
        color: data.color || 'default',
        type: data.type || 'richtext',
        checkItems: data.checkItems ? JSON.stringify(data.checkItems) : null,
        labels: null, // set by syncNoteLabels below
        images: data.images ? JSON.stringify(data.images) : null,
        links: data.links ? JSON.stringify(data.links) : null,
        isArchived: data.isArchived || false,
        reminder: data.reminder || null,
        isMarkdown: data.isMarkdown || false,
        size: data.size || 'small',
        autoGenerated: data.autoGenerated || null,
        aiProvider: data.aiProvider || null,
        notebookId: data.notebookId || null,
      },
    })

    // Sync labels (JSON + labelRelations + Label rows) in one call
    if (data.labels && data.labels.length > 0) {
      await syncNoteLabels(note.id, data.labels, data.notebookId ?? null, session.user.id)
    }

    if (!data.skipRevalidation) {
      // Revalidate main page (handles both inbox and notebook views via query params)
      revalidatePath('/home')
    }

    // Fire-and-forget: run AI operations in background without blocking the response
    const userId = session.user.id
    const noteId = note.id
    const content = data.content
    const notebookId = data.notebookId
    const hasUserLabels = data.labels && data.labels.length > 0
    // Read while the request is still open: the settings belong to the signed-in session.
    const settingsPromise = !hasUserLabels && notebookId ? getAISettings(userId) : null
    settingsPromise?.catch(() => {}) // handled where it is awaited, below

    // Use setImmediate-like pattern to not block the response
    ;(async () => {
      // Embedding + chunks, only with AI consent (see reindexNoteNow).
      await reindexNoteNow(noteId, data.title ?? null, content)

      // Background task 2: Auto-labeling (only if no user labels and has notebook)
      if (settingsPromise && notebookId) {
        try {
          const userAISettings = await settingsPromise
          const autoLabelingEnabled = userAISettings.autoLabeling !== false
          const autoLabelingConfidence = await getConfigNumber(
            'AUTO_LABELING_CONFIDENCE_THRESHOLD',
            70,
          )

          // Background AI: requires the persisted consent.
          if (autoLabelingEnabled && userAISettings.aiProcessingConsent === true) {
            // Detect user's language from their existing notes for localized prompts
            let userLang = 'en'
            try {
              const langResult = await prisma.note.groupBy({
                by: ['language'],
                where: { userId, language: { not: null } },
                _count: true,
                orderBy: { _count: { language: 'desc' } },
                take: 1,
              })
              if (langResult.length > 0 && langResult[0].language) {
                userLang = langResult[0].language
              }
            } catch {
              // language unknown: English prompts
            }

            const suggestions = await runWithAiUsage({ userId, feature: 'auto_tag' }, () =>
              contextualAutoTagService.suggestLabels(content, notebookId, userId, userLang),
            )

            const appliedLabels = suggestions
              .filter((s) => s.confidence >= autoLabelingConfidence)
              .map((s) => s.label)

            if (appliedLabels.length > 0) {
              // Merge with existing labels
              const existing = await prisma.note.findUnique({
                where: { id: noteId },
                select: { labels: true },
              })
              let existingNames: string[] = []
              if (existing?.labels) {
                try {
                  const parsed = existing.labels as unknown
                  existingNames = Array.isArray(parsed)
                    ? parsed.filter(
                        (n): n is string => typeof n === 'string' && n.trim().length > 0,
                      )
                    : []
                } catch {
                  existingNames = []
                }
              }
              const merged = [...new Set([...existingNames, ...appliedLabels])]
              await syncNoteLabels(noteId, merged, notebookId ?? null, userId)
              if (!data.skipRevalidation) {
                revalidatePath('/home')
              }
            }
          }
        } catch (error) {
          console.error('[BG] Auto-labeling failed:', error)
        }
      }
    })().catch((e) => console.error('[BG] Uncaught background error:', e))

    return parseNote(note)
  } catch (error) {
    console.error('Error creating note:', error)
    throw new Error('Failed to create note')
  }
}

// Server actions are public POST endpoints: only these scalar fields may reach Prisma.
// Unknown keys (relations such as `user`, `notebook`, `labelRelations`) are stripped.
const updateNoteInputSchema = z.object({
  title: z.string().nullable().optional(),
  content: z.string().optional(),
  color: z.string().max(64).optional(),
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  type: z.enum(['text', 'markdown', 'richtext', 'checklist', 'daily']).optional(),
  checkItems: z.array(z.any()).nullable().optional(),
  labels: z.array(z.string()).nullable().optional(),
  images: z.array(z.string()).nullable().optional(),
  illustrationSvg: z.string().nullable().optional(),
  links: z.array(z.any()).nullable().optional(),
  reminder: z.coerce.date().nullable().optional(),
  isMarkdown: z.boolean().optional(),
  size: z.enum(['small', 'medium', 'large']).optional(),
  autoGenerated: z.boolean().nullable().optional(),
  aiProvider: z.string().nullable().optional(),
  notebookId: z.string().nullable().optional(),
})

/** The signed-in user's right on a note: its owner, or someone it was shared with. */
async function getNoteAccess(noteId: string, userId: string) {
  const note = await prisma.note.findUnique({
    where: { id: noteId },
    select: {
      userId: true,
      trashedAt: true,
      shares: { where: { userId, status: 'accepted' }, select: { permission: true } },
    },
  })
  if (!note) return null
  if (note.userId === userId) return { ownerId: userId, isOwner: true, canEdit: true }
  const share = note.shares[0]
  if (!share || !note.userId || note.trashedAt) return null
  return { ownerId: note.userId, isOwner: false, canEdit: share.permission === 'edit' }
}

// Update a note
export async function updateNote(
  id: string,
  data: {
    title?: string | null
    content?: string
    color?: string
    isPinned?: boolean
    isArchived?: boolean
    type?: NoteType
    checkItems?: CheckItem[] | null
    labels?: string[] | null
    images?: string[] | null
    illustrationSvg?: string | null
    links?: any[] | null
    reminder?: Date | null
    isMarkdown?: boolean
    size?: 'small' | 'medium' | 'large'
    autoGenerated?: boolean | null
    aiProvider?: string | null
    notebookId?: string | null
  },
  options?: { skipContentTimestamp?: boolean; skipRevalidation?: boolean },
) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  data = updateNoteInputSchema.parse(data) as typeof data

  const access = await getNoteAccess(id, session.user.id)
  if (!access) throw new Error('Note not found')
  if (!access.canEdit) throw new Error('This note is shared with you in read-only mode')
  const { ownerId, isOwner } = access
  if (!isOwner) {
    // Labels, colour, reminder, notebook… belong to the owner: only the text is changed.
    data = pickSharedEditFields(data)
    if (Object.keys(data).length === 0) throw new Error('Only the owner can change this')
  }

  if (data.notebookId) {
    const ownsNotebook = await prisma.notebook.findFirst({
      where: { id: data.notebookId, userId: session.user.id },
      select: { id: true },
    })
    if (!ownsNotebook) throw new Error('Notebook not found')
  }

  try {
    const oldNote = await prisma.note.findUnique({
      where: { id, userId: ownerId },
      select: {
        labels: true,
        notebookId: true,
        reminder: true,
        content: true,
        title: true,
        historyEnabled: true,
      },
    })
    const oldLabels: string[] = oldNote?.labels ? JSON.parse(oldNote.labels) : []
    const oldNotebookId = oldNote?.notebookId

    const updateData: any = { ...data }
    if (updateData.title !== undefined) {
      updateData.title = stripNullBytes(updateData.title)
    }
    if (updateData.content !== undefined) {
      updateData.content = stripNullBytes(updateData.content)
    }

    // Reset isReminderDone only when reminder date actually changes (not on every save)
    if ('reminder' in data && data.reminder !== null) {
      const newTime = new Date(data.reminder as Date).getTime()
      const oldTime = oldNote?.reminder ? new Date(oldNote.reminder).getTime() : null
      if (newTime !== oldTime) {
        updateData.isReminderDone = false
      }
    }

    if (data.content !== undefined) {
      const noteId = id
      const content = data.content
      const title = data.title !== undefined ? data.title : (oldNote?.title ?? null)
      scheduleNoteReindex(noteId, title, content)
    }

    if ('checkItems' in data)
      updateData.checkItems = data.checkItems ? JSON.stringify(data.checkItems) : null
    // labels handled by syncNoteLabels below
    delete updateData.labels
    if ('images' in data) updateData.images = data.images ? JSON.stringify(data.images) : null
    if ('illustrationSvg' in data) updateData.illustrationSvg = data.illustrationSvg
    if ('links' in data) updateData.links = data.links ? JSON.stringify(data.links) : null
    if ('notebookId' in data) updateData.notebookId = data.notebookId
    // Explicitly handle size to ensure it propagates
    if ('size' in data && data.size) updateData.size = data.size

    // Only update contentUpdatedAt for actual content changes, NOT for property changes
    // (size, color, isPinned, isArchived are properties, not content)
    // skipContentTimestamp=true is used by the inline editor to avoid bumping "Recent" on every auto-save
    const contentFields = ['title', 'content', 'checkItems', 'images', 'links', 'illustrationSvg']
    const isContentChange = contentFields.some((field) => field in data)
    if (isContentChange && !options?.skipContentTimestamp) {
      updateData.contentUpdatedAt = new Date()
    }

    let note
    try {
      note = await prisma.note.update({
        where: { id, userId: ownerId },
        data: updateData,
      })
    } catch (dbError: any) {
      console.error('[updateNote] FAILED:', dbError.code, dbError.message)
      throw dbError
    }

    // Sync labels (JSON + labelRelations + Label rows)
    const notebookMoved = data.notebookId !== undefined && data.notebookId !== oldNotebookId
    if (data.labels !== undefined || notebookMoved) {
      const labelsToSync = data.labels !== undefined ? data.labels || [] : oldLabels
      const effectiveNotebookId = data.notebookId !== undefined ? data.notebookId : oldNotebookId
      await syncNoteLabels(id, labelsToSync, effectiveNotebookId ?? null, session.user.id)
    }

    try {
      const historyEnabled = oldNote?.historyEnabled === true
      if (historyEnabled && shouldCaptureHistorySnapshot(data as Record<string, unknown>)) {
        const mode = await getNoteHistoryMode(ownerId)
        if (mode === 'manual') {
          // No auto-snapshot in manual mode — user commits explicitly
        } else {
          const shouldAuto = await shouldCreateAutoSnapshot({
            noteId: id,
            userId: ownerId,
            updateData: data as Record<string, unknown>,
            existingContent: oldNote?.content ?? '',
            existingTitle: oldNote?.title ?? null,
          })
          if (shouldAuto) {
            await createNoteHistorySnapshot({
              noteId: id,
              userId: ownerId,
              reason: 'update',
            })
          }
        }
      }
    } catch (snapshotError) {
      console.error('[HISTORY] Failed to create snapshot after update:', snapshotError)
    }

    if (data.content !== undefined) {
      syncNoteLinksForNote(id, ownerId, data.content).catch((err) => {
        console.error('[NoteLink] sync failed after updateNote:', err)
      })
    }

    // Only revalidate for STRUCTURAL changes that affect the page layout/lists
    // Content edits (title, content, size, color) use optimistic UI — no refresh needed
    const structuralFields = ['isPinned', 'isArchived', 'labels', 'notebookId']
    const isStructuralChange = structuralFields.some((field) => field in data)

    if (!options?.skipRevalidation) {
      try {
        revalidatePath(`/note/${id}`)
      } catch {
        // the note is saved; refreshing the cached page is optional
      }
      try {
        revalidatePath('/home')
      } catch {
        // same as above
      }

      if (isStructuralChange) {
        if (data.isArchived !== undefined) {
          revalidatePath('/archive')
        }

        if (data.notebookId !== undefined && data.notebookId !== oldNotebookId) {
          if (oldNotebookId) {
            revalidatePath(`/notebook/${oldNotebookId}`)
          }
          if (data.notebookId) {
            revalidatePath(`/notebook/${data.notebookId}`)
          }
        }
      }
    }

    if (data.labels !== undefined) {
      const refreshed = await prisma.note.findUnique({ where: { id } })
      if (refreshed) return parseNote(refreshed)
    }

    return isOwner ? parseNote(note) : { ...parseNote(note), ...sharedNoteFlags('edit') }
  } catch (error) {
    console.error('Error updating note:', error)
    throw error // Re-throw the REAL error, not a generic one
  }
}

const MAX_BULK_MOVE = 200

export async function bulkMoveNotes(
  ids: string[],
  notebookId: string,
  options?: { skipRevalidation?: boolean },
) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const unique = [...new Set(ids.filter((id) => typeof id === 'string' && id.length > 0))].slice(
    0,
    MAX_BULK_MOVE,
  )
  if (unique.length === 0) return { success: true, count: 0 }

  const notebook = await prisma.notebook.findFirst({
    where: { id: notebookId, userId: session.user.id, trashedAt: null },
    select: { id: true },
  })
  if (!notebook) throw new Error('Notebook not found')

  try {
    const result = await prisma.note.updateMany({
      where: { id: { in: unique }, userId: session.user.id, trashedAt: null },
      data: { notebookId },
    })
    if (!options?.skipRevalidation) {
      revalidatePath('/home')
      revalidatePath(`/notebook/${notebookId}`)
    }
    return { success: true, count: result.count }
  } catch (error) {
    console.error('Error bulk-moving notes:', error)
    throw new Error('Failed to move notes')
  }
}

// Toggle functions
export async function togglePin(
  id: string,
  isPinned: boolean,
  options?: { skipRevalidation?: boolean },
) {
  return updateNote(id, { isPinned }, options)
}
export async function toggleArchive(
  id: string,
  isArchived: boolean,
  options?: { skipRevalidation?: boolean },
) {
  return updateNote(id, { isArchived }, options)
}

type EditorSaveResult =
  { ok: true; note: Note } | { ok: false; reason: 'conflict'; contentUpdatedAt: string }

/**
 * Save from the note editor, refusing to overwrite text changed elsewhere (another tab, device or
 * an AI tool) since `expectedContentUpdatedAt`. Returns the conflict instead of throwing: server
 * action error messages are hidden in production. `null` skips the check ("keep my version").
 */
export async function saveNoteFromEditor(
  id: string,
  data: Parameters<typeof updateNote>[1],
  expectedContentUpdatedAt: string | null,
  options?: Parameters<typeof updateNote>[2],
): Promise<EditorSaveResult> {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  if (expectedContentUpdatedAt) {
    const access = await getNoteAccess(id, session.user.id)
    const current = access
      ? await prisma.note.findUnique({
          where: { id, userId: access.ownerId },
          select: { contentUpdatedAt: true, content: true, title: true },
        })
      : null
    const changedSince =
      current && current.contentUpdatedAt.getTime() > new Date(expectedContentUpdatedAt).getTime()
    const differs =
      current &&
      ((data.content !== undefined && data.content !== current.content) ||
        (data.title !== undefined && (data.title ?? null) !== (current.title ?? null)))
    if (changedSince && differs) {
      return {
        ok: false,
        reason: 'conflict',
        contentUpdatedAt: current.contentUpdatedAt.toISOString(),
      }
    }
  }

  return { ok: true, note: await updateNote(id, data, options) }
}

// Optimized version for drag & drop - no revalidation to prevent double refresh
export async function updateFullOrderWithoutRevalidation(ids: string[]) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')
  const userId = session.user.id
  try {
    // Verify all notes belong to the user before updating
    const notes = await prisma.note.findMany({
      where: { id: { in: ids }, userId },
      select: { id: true },
    })
    const ownedIds = new Set(notes.map((n) => n.id))
    const validIds = ids.filter((id) => ownedIds.has(id))

    const updates = validIds.map((id: string, index: number) =>
      prisma.note.update({ where: { id }, data: { order: index } }),
    )
    await prisma.$transaction(updates)
    return { success: true }
  } catch (error) {
    throw new Error('Failed to update order')
  }
}

// Get all notes including those shared with the user. A failed read throws: an empty list would
// tell people that their notes are gone.
export async function getAllNotes(includeArchived = false, notebookId?: string) {
  const session = await auth()
  if (!session?.user?.id) return []

  const userId = session.user.id

  const whereClause: any = {
    userId,
    trashedAt: null,
    ...(includeArchived ? {} : { isArchived: false }),
    ...(notebookId !== undefined ? { notebookId: notebookId || null } : {}),
  }

  const ownNotes = await prisma.note.findMany({
    where: whereClause,
    select: NOTE_LIST_SELECT,
    orderBy: [{ isPinned: 'desc' }, { order: 'asc' }, { updatedAt: 'desc' }],
  })

  if (notebookId) {
    return ownNotes.map(parseNote)
  }

  const [acceptedShares] = await Promise.all([
    prisma.noteShare.findMany({
      where: { userId, status: 'accepted' },
      include: { note: { select: NOTE_LIST_SELECT } },
    }),
  ])

  const sharedNotes = acceptedShares
    .filter((share) => share.note && (includeArchived || !share.note.isArchived))
    .map((share) => ({ ...share.note, ...sharedNoteFlags(share.permission) }))

  return [...ownNotes.map(parseNote), ...sharedNotes.map(parseNote)]
}

// Get count of unassigned notes (Inbox count) — notes without a notebook
export async function getInboxCount() {
  const session = await auth()
  if (!session?.user?.id) return 0

  try {
    const count = await prisma.note.count({
      where: {
        userId: session.user.id,
        notebookId: null,
        isArchived: false,
        trashedAt: null,
      },
    })
    return count
  } catch (error) {
    console.error('Error counting inbox notes:', error)
    return 0
  }
}

export async function getNoteById(noteId: string) {
  const session = await auth()
  if (!session?.user?.id) return null

  const userId = session.user.id

  try {
    const note = await prisma.note.findFirst({
      where: {
        id: noteId,
        OR: [
          { userId: userId },
          {
            shares: {
              some: {
                userId: userId,
                status: 'accepted',
              },
            },
          },
        ],
      },
      include: {
        shares: { where: { userId, status: 'accepted' }, select: { permission: true } },
      },
    })

    if (!note) return null

    const { shares, ...ownNote } = note
    if (ownNote.userId === userId) return parseNote(ownNote)
    return { ...parseNote(ownNote), ...sharedNoteFlags(shares[0]?.permission) }
  } catch (error) {
    console.error('Error fetching note:', error)
    return null
  }
}

// ─── Delegating wrappers ────────────────────────────────────────────────────
// 'use server' files only allow `export async function` declarations.
// Each wrapper is a thin pass-through to the dedicated sub-module.
import {
  getNoteHistory as _getNoteHistory,
  restoreNoteVersion as _restoreNoteVersion,
  commitNoteHistory as _commitNoteHistory,
  deleteNoteHistoryEntry as _deleteNoteHistoryEntry,
  enableNoteHistory as _enableNoteHistory,
} from './notes-history'
import {
  deleteNote as _deleteNote,
  trashNote as _trashNote,
  restoreNote as _restoreNote,
  bulkTrashNotes as _bulkTrashNotes,
  restoreNotes as _restoreNotes,
  getTrashedNotes as _getTrashedNotes,
  permanentDeleteNote as _permanentDeleteNote,
  discardEmptyNote as _discardEmptyNote,
  emptyTrash as _emptyTrash,
  cleanupOrphanedImages as _cleanupOrphanedImages,
  getTrashCount as _getTrashCount,
  getTrashedNotebooks as _getTrashedNotebooks,
} from './notes-trash'
import {
  removeCollaborator as _removeCollaborator,
  getNoteCollaborators as _getNoteCollaborators,
  createShareRequest as _createShareRequest,
  getPendingShareRequests as _getPendingShareRequests,
  respondToShareRequest as _respondToShareRequest,
  getAcceptedSharedNotes as _getAcceptedSharedNotes,
  getPendingShareCount as _getPendingShareCount,
  leaveSharedNote as _leaveSharedNote,
} from './notes-sharing'
import { runWithAiUsage } from '@/lib/ai/usage/context'

// History
export async function getNoteHistory(...args: Parameters<typeof _getNoteHistory>) {
  return _getNoteHistory(...args)
}
export async function restoreNoteVersion(...args: Parameters<typeof _restoreNoteVersion>) {
  return _restoreNoteVersion(...args)
}
export async function commitNoteHistory(...args: Parameters<typeof _commitNoteHistory>) {
  return _commitNoteHistory(...args)
}
export async function deleteNoteHistoryEntry(...args: Parameters<typeof _deleteNoteHistoryEntry>) {
  return _deleteNoteHistoryEntry(...args)
}
export async function enableNoteHistory(...args: Parameters<typeof _enableNoteHistory>) {
  return _enableNoteHistory(...args)
}

// Trash & images
export async function deleteNote(...args: Parameters<typeof _deleteNote>) {
  return _deleteNote(...args)
}
export async function trashNote(...args: Parameters<typeof _trashNote>) {
  return _trashNote(...args)
}
export async function restoreNote(...args: Parameters<typeof _restoreNote>) {
  return _restoreNote(...args)
}
export async function bulkTrashNotes(...args: Parameters<typeof _bulkTrashNotes>) {
  return _bulkTrashNotes(...args)
}
export async function restoreNotes(...args: Parameters<typeof _restoreNotes>) {
  return _restoreNotes(...args)
}
export async function getTrashedNotes(...args: Parameters<typeof _getTrashedNotes>) {
  return _getTrashedNotes(...args)
}
export async function permanentDeleteNote(...args: Parameters<typeof _permanentDeleteNote>) {
  return _permanentDeleteNote(...args)
}
export async function emptyTrash(...args: Parameters<typeof _emptyTrash>) {
  return _emptyTrash(...args)
}
export async function discardEmptyNote(...args: Parameters<typeof _discardEmptyNote>) {
  return _discardEmptyNote(...args)
}
export async function cleanupOrphanedImages(...args: Parameters<typeof _cleanupOrphanedImages>) {
  return _cleanupOrphanedImages(...args)
}
export async function getTrashCount(...args: Parameters<typeof _getTrashCount>) {
  return _getTrashCount(...args)
}
export async function getTrashedNotebooks(...args: Parameters<typeof _getTrashedNotebooks>) {
  return _getTrashedNotebooks(...args)
}

export async function removeCollaborator(...args: Parameters<typeof _removeCollaborator>) {
  return _removeCollaborator(...args)
}
export async function getNoteCollaborators(...args: Parameters<typeof _getNoteCollaborators>) {
  return _getNoteCollaborators(...args)
}
export async function createShareRequest(...args: Parameters<typeof _createShareRequest>) {
  return _createShareRequest(...args)
}
export async function getPendingShareRequests(
  ...args: Parameters<typeof _getPendingShareRequests>
) {
  return _getPendingShareRequests(...args)
}
export async function respondToShareRequest(...args: Parameters<typeof _respondToShareRequest>) {
  return _respondToShareRequest(...args)
}
export async function getAcceptedSharedNotes(...args: Parameters<typeof _getAcceptedSharedNotes>) {
  return _getAcceptedSharedNotes(...args)
}
export async function getPendingShareCount(...args: Parameters<typeof _getPendingShareCount>) {
  return _getPendingShareCount(...args)
}
export async function leaveSharedNote(...args: Parameters<typeof _leaveSharedNote>) {
  return _leaveSharedNote(...args)
}
