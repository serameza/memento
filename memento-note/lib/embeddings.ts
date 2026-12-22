import { createHash } from 'crypto'
import PQueue from 'p-queue'
import prisma from '@/lib/prisma'
import { hasPersistedAiConsent } from '@/lib/consent/server-consent'

/**
 * Upsert a note embedding into the NoteEmbedding table.
 * Uses a single SQL UPSERT to avoid race conditions.
 * The SQL template is fully static — no user data is interpolated into the query string.
 */
export async function upsertNoteEmbedding(
  noteId: string,
  embedding: number[],
  contentHash: string | null = null,
): Promise<void> {
  const vecStr = `[${embedding.join(',')}]`
  await prisma.$executeRawUnsafe(
    `INSERT INTO "NoteEmbedding" ("id", "noteId", "embedding", "contentHash", "createdAt")
     VALUES (gen_random_uuid(), $1, $2::vector, $3, now())
     ON CONFLICT ("noteId")
     DO UPDATE SET "embedding" = EXCLUDED."embedding", "contentHash" = EXCLUDED."contentHash", "createdAt" = now()`,
    noteId,
    vecStr,
    contentHash,
  )
}

function noteContentHash(title: string | null, content: string): string {
  return createHash('sha256')
    .update(`${title ?? ''}\n${content}`)
    .digest('hex')
}

const EMBEDDING_DEBOUNCE_MS = 60_000
const pendingReindex = new Map<string, ReturnType<typeof setTimeout>>()

/**
 * Re-index a note once it has been idle for a minute, instead of on every autosave,
 * and skip the provider call entirely when the text has not changed.
 */
export function scheduleNoteReindex(noteId: string, title: string | null, content: string): void {
  clearTimeout(pendingReindex.get(noteId))
  pendingReindex.set(
    noteId,
    setTimeout(() => {
      pendingReindex.delete(noteId)
      void reindexNoteNow(noteId, title, content)
    }, EMBEDDING_DEBOUNCE_MS),
  )
}

/** Per consent: enough for the search to work at once, and a known limit on what it costs us. */
const CATCH_UP_LIMIT = 200
const catchUpQueue = new PQueue({ concurrency: 2 })
const catchUpUsers = new Set<string>()

/**
 * Notes written before the user allowed AI processing have no vector: search and links would
 * ignore them until their next edit. Indexes the latest ones in the background, at the same cost
 * as saving a note.
 */
export async function indexNotesWithoutVector(userId: string): Promise<void> {
  if (catchUpUsers.has(userId)) return
  catchUpUsers.add(userId)
  try {
    const notes = await prisma.note.findMany({
      where: { userId, trashedAt: null, content: { not: '' }, noteEmbedding: { is: null } },
      select: { id: true },
      orderBy: { updatedAt: 'desc' },
      take: CATCH_UP_LIMIT,
    })
    await catchUpQueue.addAll(
      notes.map(({ id }) => async () => {
        // Read when its turn comes: the note may have changed since.
        const note = await prisma.note.findUnique({
          where: { id },
          select: { title: true, content: true },
        })
        if (note) await reindexNoteNow(id, note.title, note.content)
      }),
    )
  } catch (e) {
    console.error('[BG] Indexing after AI consent failed:', e)
  } finally {
    catchUpUsers.delete(userId)
  }
}

/** Index a note now (embedding + chunks), skipped when its text is unchanged. */
export async function reindexNoteNow(
  noteId: string,
  title: string | null,
  content: string,
): Promise<void> {
  const hash = noteContentHash(title, content)
  // Note text goes to the embedding provider: only for users who allowed AI processing.
  const owner = await prisma.note
    .findUnique({ where: { id: noteId }, select: { userId: true } })
    .catch(() => null)
  if (!owner?.userId || !(await hasPersistedAiConsent(owner.userId))) return
  try {
    const existing = await prisma.noteEmbedding.findUnique({
      where: { noteId },
      select: { contentHash: true },
    })
    if (existing?.contentHash === hash) return

    const { embeddingService } = await import('@/lib/ai/services/embedding.service')
    const { embedding } = await embeddingService.generateNoteEmbedding(title, content)
    if (embedding) await upsertNoteEmbedding(noteId, embedding, hash)
  } catch (e) {
    console.error('[BG] Embedding regeneration failed:', e)
  }

  try {
    const { chunkIndexingService } = await import('@/lib/ai/services/chunk-indexing.service')
    await chunkIndexingService.indexNote(noteId, title, content)
  } catch (e) {
    console.error('[BG] Chunk indexing failed:', e)
  }
}
