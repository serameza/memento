import { getChatProvider } from '../factory'
import { embeddingService } from './embedding.service'
import { getSystemConfig } from '@/lib/config'
import prisma from '@/lib/prisma'
import { Prisma } from '@prisma/client'
import { upsertNoteEmbedding } from '@/lib/embeddings'
import { excerptPlainNoteContent, prepareNoteTextForEmbedding } from '@/lib/text/plain-text'
import { detectTextDirection } from '@/lib/clip/rtl-content'
import { detectUserLanguage } from '@/lib/i18n/detect-user-language'
import type { SupportedLanguage } from '@/lib/i18n/load-translations'
import {
  buildMemoryEchoInsightPrompt,
  getMemoryEchoInsightFallback,
} from '@/lib/ai/memory-echo-i18n'
import {
  SEMANTIC_SIMILARITY_FLOOR_CLIP,
  SEMANTIC_SIMILARITY_FLOOR_DEMO,
  SEMANTIC_SIMILARITY_FLOOR,
} from '@/lib/ai/semantic-proximity'
import { runWithAiUsage } from '@/lib/ai/usage/context'

interface NoteConnection {
  note1: {
    id: string
    title: string | null
    content: string
    createdAt: Date
  }
  note2: {
    id: string
    title: string | null
    content: string | null
    createdAt: Date
  }
  similarityScore: number
  insight: string
  daysApart: number
}

interface MemoryEchoInsight {
  id: string
  note1Id: string
  note2Id: string
  note1: {
    id: string
    title: string | null
    content: string
  }
  note2: {
    id: string
    title: string | null
    content: string
  }
  similarityScore: number
  insight: string
  insightDate: Date
  viewed: boolean
  feedback: string | null
}

/**
 * Memory Echo Service - Proactive note connections
 * "I didn't search, it found me"
 */
class MemoryEchoService {
  /** Exact pairwise comparison up to this many notes, nearest-neighbour search beyond. */
  private readonly EXACT_PAIRS_MAX_NOTES = 1500
  /** Nearest neighbours fetched per note when looking for connections (large accounts). */
  private readonly NEIGHBOURS_PER_NOTE = 16
  /** Chunk-level refinement only for pairs this close below the threshold, at most this often. */
  private readonly CHUNK_CHECK_MARGIN = 0.1
  private readonly MAX_CHUNK_CHECKS = 30

  private readonly SIMILARITY_THRESHOLD = SEMANTIC_SIMILARITY_FLOOR
  private readonly SIMILARITY_THRESHOLD_DEMO = SEMANTIC_SIMILARITY_FLOOR_DEMO
  private readonly SIMILARITY_THRESHOLD_CLIP = SEMANTIC_SIMILARITY_FLOOR_CLIP
  private readonly MIN_DAYS_APART = 7 // Notes must be at least 7 days apart
  private readonly MIN_DAYS_APART_CLIP = 0 // Clipped notes (sourceUrl): same day is fine
  private readonly MIN_DAYS_APART_DEMO = 0 // No delay for demo mode
  private readonly MAX_INSIGHTS_PER_USER = 100 // Prevent spam

  private isClippedNote(note: { sourceUrl?: string | null }): boolean {
    return Boolean(note.sourceUrl?.trim())
  }

  private passesTimeDiversityFilter(
    daysApart: number,
    noteA: { sourceUrl?: string | null },
    noteB: { sourceUrl?: string | null },
    demoMode: boolean,
  ): boolean {
    if (demoMode) return true
    const minDays =
      this.isClippedNote(noteA) || this.isClippedNote(noteB)
        ? this.MIN_DAYS_APART_CLIP
        : this.MIN_DAYS_APART
    return daysApart >= minDays
  }

  private isRtlOrClipNote(note: {
    sourceUrl?: string | null
    content?: string
    title?: string | null
  }): boolean {
    if (this.isClippedNote(note)) return true
    if (note.content?.includes('clip-article--rtl')) return true
    const sample = prepareNoteTextForEmbedding(note.title, note.content || '')
    return detectTextDirection(sample) === 'rtl'
  }

  private pairSimilarityThreshold(
    noteA: { sourceUrl?: string | null; content?: string; title?: string | null },
    noteB: { sourceUrl?: string | null; content?: string; title?: string | null },
    demoMode: boolean,
  ): number {
    if (demoMode) return this.SIMILARITY_THRESHOLD_DEMO
    if (this.isRtlOrClipNote(noteA) || this.isRtlOrClipNote(noteB)) {
      return this.SIMILARITY_THRESHOLD_CLIP
    }
    return this.SIMILARITY_THRESHOLD
  }

  /** Full plain text sent to the API and used to resolve blocks (not truncated). */
  private connectionPlainText(title: string | null, content: string): string {
    return prepareNoteTextForEmbedding(title, content)
  }

  private async upsertNoteEmbeddingFromNote(note: {
    id: string
    title: string | null
    content: string
  }): Promise<number[] | null> {
    const text = prepareNoteTextForEmbedding(note.title, note.content)
    if (!text.trim()) return null
    try {
      const { embedding } = await embeddingService.generateNoteEmbedding(note.title, note.content)
      if (embedding?.length) {
        await upsertNoteEmbedding(note.id, embedding)
        return embedding
      }
    } catch (error) {
      console.error(`[MemoryEcho] embedding failed for note ${note.id}:`, error)
    }
    return null
  }

  /**
   * Generate embeddings for notes that don't have one yet
   */
  private async ensureEmbeddings(userId: string): Promise<void> {
    // Only notes without an embedding (re-embedding every clip on each call cost one provider
    // call per clip, every time).
    const notes = await prisma.note.findMany({
      where: {
        userId,
        isArchived: false,
        trashedAt: null,
        noteEmbedding: { is: null },
      },
      select: {
        id: true,
        title: true,
        content: true,
      },
    })

    for (const note of notes) {
      if (!note.content?.trim()) continue
      await this.upsertNoteEmbeddingFromNote(note)
    }
  }

  /**
   * Find meaningful connections between user's notes
   */
  async findConnections(userId: string, demoMode: boolean = false): Promise<NoteConnection[]> {
    // No AI consent (GDPR): nothing is sent to the provider
    const userSettings = await prisma.userAISettings.findUnique({
      where: { userId },
      select: { aiProcessingConsent: true },
    })
    if (!userSettings?.aiProcessingConsent) {
      return []
    }

    // Ensure all notes have embeddings before searching for connections
    await this.ensureEmbeddings(userId)

    const candidates = await this.candidatePairs(userId, demoMode)

    const pairs = new Map<string, { n1: string; n2: string; sim: number }>()
    for (const c of candidates) {
      const [n1, n2] = c.n1 < c.n2 ? [c.n1, c.n2] : [c.n2, c.n1]
      pairs.set(`${n1}|${n2}`, { n1, n2, sim: Number(c.sim) })
    }
    if (pairs.size === 0) return []

    // Light metadata for the notes involved (a content prefix is enough for clip / RTL detection)
    const involvedIds = [...new Set([...pairs.values()].flatMap((p) => [p.n1, p.n2]))]
    const metaRows = await prisma.$queryRaw<
      Array<{
        id: string
        title: string | null
        sourceUrl: string | null
        createdAt: Date
        content: string
      }>
    >(
      Prisma.sql`SELECT id, title, "sourceUrl", "createdAt", LEFT(content, 4000) AS content FROM "Note" WHERE id = ANY(${involvedIds}::text[])`,
    )
    const meta = new Map(metaRows.map((n) => [n.id, n]))

    // Load user feedback to adjust thresholds per note
    const feedbackInsights = await prisma.memoryEchoInsight.findMany({
      where: { userId, feedback: { not: null } },
      select: { note1Id: true, note2Id: true, feedback: true },
    })

    const notePenalty = new Map<string, number>() // positive = higher threshold (penalty), negative = lower (boost)
    for (const fi of feedbackInsights) {
      if (fi.feedback === 'thumbs_down') {
        notePenalty.set(fi.note1Id, (notePenalty.get(fi.note1Id) || 0) + 0.15)
        notePenalty.set(fi.note2Id, (notePenalty.get(fi.note2Id) || 0) + 0.15)
      } else if (fi.feedback === 'thumbs_up') {
        notePenalty.set(fi.note1Id, (notePenalty.get(fi.note1Id) || 0) - 0.05)
        notePenalty.set(fi.note2Id, (notePenalty.get(fi.note2Id) || 0) - 0.05)
      }
    }

    const scored: Array<{
      n1: string
      n2: string
      score: number
      daysApart: number
      snippet?: string
    }> = []
    let chunkChecks = 0
    for (const { n1, n2, sim } of [...pairs.values()].sort((a, b) => b.sim - a.sim)) {
      const note1 = meta.get(n1)
      const note2 = meta.get(n2)
      if (!note1 || !note2) continue

      const baseThreshold = this.pairSimilarityThreshold(note1, note2, demoMode)
      const adjustedThreshold =
        baseThreshold + (notePenalty.get(n1) || 0) + (notePenalty.get(n2) || 0)

      // Whole days between the two notes, independent of which one is listed first.
      const daysApart = Math.floor(
        Math.abs(note1.createdAt.getTime() - note2.createdAt.getTime()) / (1000 * 60 * 60 * 24),
      )
      // Time diversity filter: notes must be from different time periods (except recent clips)
      if (!this.passesTimeDiversityFilter(daysApart, note1, note2, demoMode)) continue

      // Chunk-level check (two notes sharing one similar section), only for pairs close to the
      // threshold and with a cap: one query per pair otherwise.
      let bestSimilarity = sim
      let snippet: string | undefined
      if (
        sim < adjustedThreshold &&
        sim >= adjustedThreshold - this.CHUNK_CHECK_MARGIN &&
        chunkChecks < this.MAX_CHUNK_CHECKS
      ) {
        chunkChecks++
        try {
          const chunkRows = await prisma.$queryRaw<
            Array<{ content: string; chunk_sim: number }>
          >(Prisma.sql`
            SELECT a.content AS content,
                   (1 - (a."embedding"::vector <=> b."embedding"::vector))::float8 AS chunk_sim
            FROM "NoteEmbeddingChunk" a
            CROSS JOIN LATERAL (
              SELECT "embedding"
              FROM "NoteEmbeddingChunk"
              WHERE "noteId" = ${n2} AND "embedding" IS NOT NULL
              ORDER BY "embedding"::vector <=> a."embedding"::vector ASC
              LIMIT 1
            ) b
            WHERE a."noteId" = ${n1} AND a."embedding" IS NOT NULL
            ORDER BY chunk_sim DESC
            LIMIT 1`)
          const row = chunkRows[0]
          if (row && Number(row.chunk_sim) > bestSimilarity) {
            bestSimilarity = Number(row.chunk_sim)
            snippet = row.content?.slice(0, 200)
          }
        } catch {
          // chunk refinement is a bonus: keep the note-level similarity
        }
      }

      if (bestSimilarity >= adjustedThreshold) {
        scored.push({ n1, n2, score: bestSimilarity, daysApart, snippet })
      }
    }

    const top = scored.sort((a, b) => b.score - a.score).slice(0, 10)
    if (top.length === 0) return []

    // Full text only for the notes actually returned
    const fullNotes = await prisma.note.findMany({
      where: { id: { in: [...new Set(top.flatMap((t) => [t.n1, t.n2]))] } },
      select: { id: true, title: true, content: true, createdAt: true },
    })
    const full = new Map(fullNotes.map((n) => [n.id, n]))

    const connections: NoteConnection[] = []
    for (const t of top) {
      const note1 = full.get(t.n1)
      const note2 = full.get(t.n2)
      if (!note1 || !note2) continue
      connections.push({
        note1: {
          id: note1.id,
          title: note1.title,
          content: this.connectionPlainText(note1.title, note1.content),
          createdAt: note1.createdAt,
        },
        note2: {
          id: note2.id,
          title: note2.title,
          content: this.connectionPlainText(note2.title, note2.content || ''),
          createdAt: note2.createdAt,
        },
        similarityScore: t.score,
        insight: '', // Will be generated by AI
        daysApart: t.daysApart,
        ...(t.snippet ? { contextSnippet: t.snippet } : {}),
      })
    }
    return connections
  }

  /**
   * Note pairs similar enough to possibly pass a threshold, computed in PostgreSQL.
   * Up to EXACT_PAIRS_MAX_NOTES notes: exact pairwise join (no pair missed). Beyond: nearest
   * neighbours through the HNSW index (pgvector 0.7 has no iterative filtered scan, hence the
   * raised ef_search).
   */
  private async candidatePairs(
    userId: string,
    demoMode: boolean,
  ): Promise<Array<{ n1: string; n2: string; sim: number }>> {
    const lowestThreshold = demoMode
      ? this.SIMILARITY_THRESHOLD_DEMO
      : Math.min(this.SIMILARITY_THRESHOLD, this.SIMILARITY_THRESHOLD_CLIP)
    // Room for thumbs-up boosts and chunk-level refinement below the note-level threshold.
    const floor = lowestThreshold - this.CHUNK_CHECK_MARGIN - 0.1

    const [{ count }] = await prisma.$queryRaw<Array<{ count: number }>>(Prisma.sql`
      SELECT COUNT(*)::int AS count FROM "NoteEmbedding" e JOIN "Note" n ON n.id = e."noteId"
      WHERE n."userId" = ${userId} AND n."isArchived" = false AND n."trashedAt" IS NULL AND e."embedding" IS NOT NULL`)

    if (count <= this.EXACT_PAIRS_MAX_NOTES) {
      return prisma.$queryRaw<Array<{ n1: string; n2: string; sim: number }>>(Prisma.sql`
        WITH v AS (
          SELECT e."noteId", e."embedding" FROM "NoteEmbedding" e JOIN "Note" n ON n.id = e."noteId"
          WHERE n."userId" = ${userId} AND n."isArchived" = false AND n."trashedAt" IS NULL AND e."embedding" IS NOT NULL
        )
        SELECT a."noteId" AS n1, b."noteId" AS n2, (1 - (a."embedding" <=> b."embedding"))::float8 AS sim
        FROM v a JOIN v b ON a."noteId" < b."noteId"
        WHERE 1 - (a."embedding" <=> b."embedding") >= ${floor}`)
    }

    return prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL hnsw.ef_search = 200')
      return tx.$queryRaw<Array<{ n1: string; n2: string; sim: number }>>(Prisma.sql`
        SELECT a."noteId" AS n1, nb."noteId" AS n2, (1 - (a."embedding" <=> nb."embedding"))::float8 AS sim
        FROM "NoteEmbedding" a
        JOIN "Note" na ON na.id = a."noteId"
        CROSS JOIN LATERAL (
          SELECT e."noteId", e."embedding"
          FROM "NoteEmbedding" e
          JOIN "Note" n ON n.id = e."noteId"
          WHERE n."userId" = ${userId} AND n."isArchived" = false AND n."trashedAt" IS NULL
            AND e."noteId" <> a."noteId" AND e."embedding" IS NOT NULL
          ORDER BY e."embedding" <=> a."embedding"
          LIMIT ${this.NEIGHBOURS_PER_NOTE}
        ) nb
        WHERE na."userId" = ${userId} AND na."isArchived" = false AND na."trashedAt" IS NULL
          AND a."embedding" IS NOT NULL
          AND 1 - (a."embedding" <=> nb."embedding") >= ${floor}`)
    })
  }

  /**
   * Generate AI explanation for the connection
   */
  async generateInsight(
    note1Title: string | null,
    note1Content: string,
    note2Title: string | null,
    note2Content: string,
    language: SupportedLanguage = 'en',
  ): Promise<string> {
    try {
      const config = await getSystemConfig()
      const provider = getChatProvider(config)

      const excerpt1 = excerptPlainNoteContent(note1Title, note1Content, 1200)
      const excerpt2 = excerptPlainNoteContent(note2Title, note2Content, 1200)
      const prompt = buildMemoryEchoInsightPrompt(
        language,
        note1Title,
        excerpt1,
        note2Title,
        excerpt2,
      )

      const response = await provider.generateText(prompt)

      const insight = response
        .replace(/^["'«»]|["'«»]$/g, '')
        .replace(/^[^.]+\.\s*/, '')
        .trim()
        .substring(0, 150)

      return insight || getMemoryEchoInsightFallback(language)
    } catch (error) {
      console.error('[MemoryEcho] Failed to generate insight:', error)
      const sample =
        excerptPlainNoteContent(note1Title, note1Content, 200) +
        excerptPlainNoteContent(note2Title, note2Content, 200)
      const rtl = detectTextDirection(sample) === 'rtl'
      if (rtl)
        return getMemoryEchoInsightFallback(
          language === 'fa' || language === 'ar' ? language : 'fa',
        )
      return getMemoryEchoInsightFallback(language)
    }
  }

  /**
   * Get next pending insight for user (based on frequency limit)
   */
  async getNextInsight(userId: string): Promise<MemoryEchoInsight | null> {
    // Check if Memory Echo is enabled for user
    const settings = await prisma.userAISettings.findUnique({
      where: { userId },
    })

    if (!settings || !settings.memoryEcho) {
      return null // Memory Echo disabled
    }

    const demoMode = settings.demoMode || false

    // Skip frequency checks in demo mode
    if (!demoMode) {
      // Check frequency limit
      const today = new Date()
      today.setHours(0, 0, 0, 0)

      const insightsShownToday = await prisma.memoryEchoInsight.count({
        where: {
          userId,
          insightDate: {
            gte: today,
          },
        },
      })

      // Frequency limits
      const maxPerDay =
        settings.memoryEchoFrequency === 'daily'
          ? 1
          : settings.memoryEchoFrequency === 'weekly'
            ? 0 // 1 per 7 days (handled below)
            : 3 // custom = 3 per day

      if (settings.memoryEchoFrequency === 'weekly') {
        // Check if shown in last 7 days
        const weekAgo = new Date(today)
        weekAgo.setDate(weekAgo.getDate() - 7)

        const recentInsight = await prisma.memoryEchoInsight.findFirst({
          where: {
            userId,
            insightDate: {
              gte: weekAgo,
            },
          },
        })

        if (recentInsight) {
          return null // Already shown this week
        }
      } else if (insightsShownToday >= maxPerDay) {
        return null // Daily limit reached
      }

      // Check total insights limit (prevent spam)
      const totalInsights = await prisma.memoryEchoInsight.count({
        where: { userId },
      })

      if (totalInsights >= this.MAX_INSIGHTS_PER_USER) {
        return null // User has too many insights
      }
    }

    // Find new connections (pass demoMode)
    const connections = await this.findConnections(userId, demoMode)

    if (connections.length === 0) {
      return null // No connections found
    }

    // Filter out already shown connections
    const existingInsights = await prisma.memoryEchoInsight.findMany({
      where: { userId },
      select: { note1Id: true, note2Id: true },
    })

    const shownPairs = new Set(existingInsights.map((i) => `${i.note1Id}-${i.note2Id}`))

    const newConnection = connections.find(
      (c) =>
        !shownPairs.has(`${c.note1.id}-${c.note2.id}`) &&
        !shownPairs.has(`${c.note2.id}-${c.note1.id}`),
    )

    if (!newConnection) {
      return null // All connections already shown
    }

    // Generate AI insight in user's language
    const userLanguage = await detectUserLanguage()
    const insightText = await runWithAiUsage({ userId, feature: 'reformulate' }, () =>
      this.generateInsight(
        newConnection.note1.title,
        newConnection.note1.content,
        newConnection.note2.title,
        newConnection.note2.content || '',
        userLanguage,
      ),
    )

    // Store insight in database
    // In demo mode, add milliseconds offset to avoid @@unique([userId, insightDate]) collision
    const insightDateValue = demoMode
      ? new Date(Date.now() + Math.floor(Math.random() * 1000))
      : new Date()

    const insight = await prisma.memoryEchoInsight.create({
      data: {
        userId,
        note1Id: newConnection.note1.id,
        note2Id: newConnection.note2.id,
        similarityScore: newConnection.similarityScore,
        insight: insightText,
        insightDate: insightDateValue,
        viewed: false,
      },
      include: {
        note1: {
          select: {
            id: true,
            title: true,
            content: true,
          },
        },
        note2: {
          select: {
            id: true,
            title: true,
            content: true,
          },
        },
      },
    })

    return insight
  }

  /**
   * Mark insight as viewed
   */
  async markAsViewed(insightId: string): Promise<void> {
    await prisma.memoryEchoInsight.update({
      where: { id: insightId },
      data: { viewed: true },
    })
  }

  /**
   * Submit feedback for insight
   */
  async submitFeedback(insightId: string, feedback: 'thumbs_up' | 'thumbs_down'): Promise<void> {
    await prisma.memoryEchoInsight.update({
      where: { id: insightId },
      data: { feedback },
    })

    // Optional: Store in AiFeedback for analytics
    const insight = await prisma.memoryEchoInsight.findUnique({
      where: { id: insightId },
      select: { userId: true, note1Id: true },
    })

    if (insight) {
      await prisma.aiFeedback.create({
        data: {
          noteId: insight.note1Id,
          userId: insight.userId,
          feedbackType: feedback,
          feature: 'memory_echo',
          originalContent: JSON.stringify({ insightId }),
          metadata: {
            timestamp: new Date().toISOString(),
          } as any,
        },
      })
    }
  }

  /**
   * Get all connections for a specific note
   */
  async getConnectionsForNote(noteId: string, userId: string): Promise<NoteConnection[]> {
    // Ensure all notes have embeddings before searching
    await this.ensureEmbeddings(userId)

    // Get the note with embedding
    const targetNote = await prisma.note.findUnique({
      where: { id: noteId },
      select: {
        id: true,
        title: true,
        content: true,
        sourceUrl: true,
        createdAt: true,
        userId: true,
      },
    })

    if (!targetNote || targetNote.userId !== userId) {
      return [] // Note not found or doesn't belong to user
    }

    // Fetch embedding separately
    const embeddingResult: Array<{ embedding: any }> = await prisma.$queryRawUnsafe(
      `SELECT "embedding"::text FROM "NoteEmbedding" WHERE "noteId" = $1`,
      noteId,
    )
    const targetEmbeddingStr = embeddingResult[0]?.embedding

    let targetEmbedding = targetEmbeddingStr
      ? embeddingService.fromVectorString(targetEmbeddingStr)
      : null

    if (!targetEmbedding && targetNote.content?.trim()) {
      targetEmbedding = await this.upsertNoteEmbeddingFromNote(targetNote)
    }

    if (!targetEmbedding) {
      return []
    }

    // Get dismissed connections for this note (to filter them out)
    const dismissedInsights = await prisma.memoryEchoInsight.findMany({
      where: {
        userId,
        dismissed: true,
        OR: [{ note1Id: noteId }, { note2Id: noteId }],
      },
      select: {
        note1Id: true,
        note2Id: true,
      },
    })

    // Create a set of dismissed note pairs for quick lookup
    const dismissedPairs = new Set(dismissedInsights.map((i) => `${i.note1Id}-${i.note2Id}`))

    // Check if user has demo mode enabled
    const settings = await prisma.userAISettings.findUnique({
      where: { userId },
    })
    const demoMode = settings?.demoMode || false

    // Similarities computed in PostgreSQL against the target note; only notes above the lowest
    // possible threshold come back (instead of every embedding of the account).
    const lowestThreshold = demoMode
      ? this.SIMILARITY_THRESHOLD_DEMO
      : Math.min(this.SIMILARITY_THRESHOLD, this.SIMILARITY_THRESHOLD_CLIP)
    const floor = lowestThreshold - 0.1
    const candidates = await prisma.$queryRaw<
      Array<{
        id: string
        title: string | null
        sourceUrl: string | null
        createdAt: Date
        content: string
        sim: number
      }>
    >(Prisma.sql`
      SELECT n.id, n.title, n."sourceUrl", n."createdAt", LEFT(n.content, 4000) AS content,
             (1 - (e."embedding" <=> t."embedding"))::float8 AS sim
      FROM "NoteEmbedding" e
      JOIN "Note" n ON n.id = e."noteId"
      CROSS JOIN (SELECT "embedding" FROM "NoteEmbedding" WHERE "noteId" = ${noteId}) t
      WHERE n."userId" = ${userId} AND n.id <> ${noteId} AND n."isArchived" = false AND n."trashedAt" IS NULL
        AND e."embedding" IS NOT NULL
        AND 1 - (e."embedding" <=> t."embedding") >= ${floor}
      ORDER BY sim DESC`)

    if (candidates.length === 0) {
      return []
    }

    // Load user feedback to adjust thresholds
    const feedbackInsights = await prisma.memoryEchoInsight.findMany({
      where: { userId, feedback: { not: null } },
      select: { note1Id: true, note2Id: true, feedback: true },
    })
    const notePenalty = new Map<string, number>()
    for (const fi of feedbackInsights) {
      if (fi.feedback === 'thumbs_down') {
        notePenalty.set(fi.note1Id, (notePenalty.get(fi.note1Id) || 0) + 0.15)
        notePenalty.set(fi.note2Id, (notePenalty.get(fi.note2Id) || 0) + 0.15)
      } else if (fi.feedback === 'thumbs_up') {
        notePenalty.set(fi.note1Id, (notePenalty.get(fi.note1Id) || 0) - 0.05)
        notePenalty.set(fi.note2Id, (notePenalty.get(fi.note2Id) || 0) - 0.05)
      }
    }

    const matched: Array<{ id: string; similarity: number; daysApart: number }> = []
    for (const otherNote of candidates) {
      // Check if this connection was dismissed
      const pairKey1 = `${targetNote.id}-${otherNote.id}`
      const pairKey2 = `${otherNote.id}-${targetNote.id}`
      if (dismissedPairs.has(pairKey1) || dismissedPairs.has(pairKey2)) {
        continue
      }

      // Whole days between the two notes, independent of which one is listed first.
      const daysApart = Math.floor(
        Math.abs(targetNote.createdAt.getTime() - otherNote.createdAt.getTime()) /
          (1000 * 60 * 60 * 24),
      )

      // Time diversity filter (recent clips skip the 7-day delay)
      if (!this.passesTimeDiversityFilter(daysApart, targetNote, otherNote, demoMode)) {
        continue
      }

      // Similarity threshold (adjusted by feedback)
      const similarity = Number(otherNote.sim)
      const baseThreshold = this.pairSimilarityThreshold(targetNote, otherNote, demoMode)
      const adjustedThreshold =
        baseThreshold + (notePenalty.get(targetNote.id) || 0) + (notePenalty.get(otherNote.id) || 0)
      if (similarity >= adjustedThreshold) {
        matched.push({ id: otherNote.id, similarity, daysApart })
      }
    }

    // Full text only for the notes actually returned
    const fullNotes = await prisma.note.findMany({
      where: { id: { in: matched.map((m) => m.id) } },
      select: { id: true, title: true, content: true, createdAt: true },
    })
    const full = new Map(fullNotes.map((n) => [n.id, n]))

    const connections: NoteConnection[] = []
    for (const m of matched) {
      const otherNote = full.get(m.id)
      if (!otherNote) continue
      connections.push({
        note1: {
          id: targetNote.id,
          title: targetNote.title,
          content: this.connectionPlainText(targetNote.title, targetNote.content),
          createdAt: targetNote.createdAt,
        },
        note2: {
          id: otherNote.id,
          title: otherNote.title,
          content: this.connectionPlainText(otherNote.title, otherNote.content || ''),
          createdAt: otherNote.createdAt,
        },
        similarityScore: m.similarity,
        insight: '', // Will be generated on demand
        daysApart: m.daysApart,
      })
    }

    // Sort by similarity score (descending)
    connections.sort((a, b) => b.similarityScore - a.similarityScore)

    return connections
  }
}

// Export singleton instance
export const memoryEchoService = new MemoryEchoService()
