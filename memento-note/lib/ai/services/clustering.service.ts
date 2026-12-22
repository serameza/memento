/**
 * Clustering Service
 *
 * Density-based clustering algorithm (DBSCAN variant) for note embeddings.
 * Groups semantically similar notes into clusters without requiring
 * a preset number of clusters.
 *
 * Algorithm:
 * 1. For each note, find neighbors within epsilon cosine distance
 * 2. Form clusters from dense regions (min_cluster_size)
 * 3. Mark outliers as noise (cluster_id = -1)
 */

import prisma from '@/lib/prisma'
import { embeddingService } from './embedding.service'
import { getChatProvider } from '@/lib/ai/factory'
import { getSystemConfig } from '@/lib/config'
import { upsertNoteEmbedding } from '@/lib/embeddings'
import { runWithAiUsage } from '@/lib/ai/usage/context'

interface ClusterResult {
  clusterId: number
  noteIds: string[]
  centroid?: number[]
  name?: string
}

interface ClusteredNote {
  noteId: string
  clusterId: number
  membershipScore: number
  isCentral: boolean
}

interface ClusteringOptions {
  minClusterSize?: number
  epsilon?: number // Cosine distance threshold (lower = more strict)
  maxClusters?: number
  /** internal: avoids a retry loop */
  _relaxedRetry?: boolean
}

class ClusteringService {
  private readonly DEFAULT_MAX_CLUSTERS = 50
  readonly MIN_NOTES_FOR_CLUSTERING = 10

  /** Generate the missing embeddings (semantic clustering needs them). */
  async ensureEmbeddings(
    userId: string,
    options?: { force?: boolean },
  ): Promise<{ created: number; total: number }> {
    const notes = await prisma.note.findMany({
      where: {
        userId,
        isArchived: false,
        trashedAt: null,
      },
      select: {
        id: true,
        title: true,
        content: true,
        sourceUrl: true,
        updatedAt: true,
        noteEmbedding: { select: { noteId: true, createdAt: true } },
      },
    })

    let created = 0

    if (notes.length > 0) {
      try {
        for (const note of notes) {
          if (!note.content?.trim()) continue
          const isClip = Boolean(note.sourceUrl?.trim())
          const missing = !note.noteEmbedding
          const isModified = note.noteEmbedding && note.updatedAt > note.noteEmbedding.createdAt
          if (!options?.force && !missing && !isModified && !isClip) continue
          try {
            const { embedding } = await embeddingService.generateNoteEmbedding(
              note.title,
              note.content,
            )
            if (embedding?.length) {
              await upsertNoteEmbedding(note.id, embedding)
              created++
            }
          } catch {
            // skip this note
          }
        }
      } catch {
        // AI provider unavailable
      }
    }

    const totalRow = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
      `SELECT COUNT(*) FROM "NoteEmbedding" ne
       INNER JOIN "Note" n ON n.id = ne."noteId"
       WHERE n."userId" = $1 AND n."trashedAt" IS NULL AND ne."embedding" IS NOT NULL`,
      userId,
    )

    return { created, total: Number(totalRow[0]?.count || 0) }
  }

  /**
   * Calculate cosine similarity between two embedding vectors in memory.
   */
  private calculateCosineSimilarityInMemory(vecA: number[], vecB: number[]): number {
    let dotProduct = 0.0
    let normA = 0.0
    let normB = 0.0
    const len = vecA.length
    for (let i = 0; i < len; i++) {
      const a = vecA[i]
      const b = vecB[i]
      dotProduct += a * b
      normA += a * a
      normB += b * b
    }
    if (normA === 0 || normB === 0) return 0
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB))
  }

  /**
   * Density-based clustering of the user's note embeddings.
   * One query loads every embedding; the rest runs in memory.
   */
  async clusterNotes(
    userId: string,
    options: ClusteringOptions = {},
  ): Promise<{
    clusters: ClusterResult[]
    clusteredNotes: ClusteredNote[]
    noiseCount: number
  }> {
    const { maxClusters = this.DEFAULT_MAX_CLUSTERS } = options

    // Fetch all user note embeddings in a single highly-optimized DB query
    const embeddingsRow = await prisma.$queryRawUnsafe<
      Array<{ noteId: string; embedding: string }>
    >(
      `SELECT ne."noteId", ne."embedding"::text AS "embedding"
       FROM "NoteEmbedding" ne
       INNER JOIN "Note" n ON n.id = ne."noteId"
       WHERE n."userId" = $1
         AND n."trashedAt" IS NULL
         AND ne."embedding" IS NOT NULL`,
      userId,
    )

    const embeddingMap = new Map<string, number[]>()
    embeddingsRow.forEach((row) => {
      if (row.embedding) {
        try {
          const vector = JSON.parse(row.embedding) as number[]
          embeddingMap.set(row.noteId, vector)
        } catch (e) {
          console.error('Error parsing embedding vector:', e)
        }
      }
    })

    const allNoteIds = Array.from(embeddingMap.keys())

    if (allNoteIds.length < this.MIN_NOTES_FOR_CLUSTERING) {
      return {
        clusters: [],
        clusteredNotes: [],
        noiseCount: allNoteIds.length,
      }
    }

    // In-memory neighbor lookup
    const findNeighborsInMemory = (noteId: string, currentEpsilon: number): string[] => {
      const vecA = embeddingMap.get(noteId)
      if (!vecA) return []
      const neighbors: string[] = []

      embeddingMap.forEach((vecB, otherId) => {
        if (otherId === noteId) return
        const similarity = this.calculateCosineSimilarityInMemory(vecA, vecB)
        const distance = 1 - similarity
        // Direct comparison: distance must be less than or equal to epsilon (distance threshold)
        if (distance <= currentEpsilon) {
          neighbors.push(otherId)
        }
      })
      return neighbors
    }

    // Mathematically correct in-memory DBSCAN cluster expansion
    const expandClusterInMemory = (
      noteId: string,
      neighbors: string[],
      currentClusterId: number,
      visited: Set<string>,
      clustered: Map<string, number>,
      currentEpsilon: number,
      currentMinSize: number,
    ): string[] => {
      const clusterMembers: string[] = [noteId]
      const queue = [...neighbors]

      // Assign all initial direct neighbors to this cluster if they are unassigned or marked as noise
      for (const neighborId of neighbors) {
        const status = clustered.get(neighborId)
        if (status === undefined || status === -1) {
          clustered.set(neighborId, currentClusterId)
          if (!clusterMembers.includes(neighborId)) {
            clusterMembers.push(neighborId)
          }
        }
      }

      while (queue.length > 0) {
        const currentNoteId = queue.shift()!

        if (!visited.has(currentNoteId)) {
          visited.add(currentNoteId)
          const currentNeighbors = findNeighborsInMemory(currentNoteId, currentEpsilon)

          // If it's a core node, expand search through its neighbors
          if (currentNeighbors.length >= currentMinSize) {
            for (const neighborId of currentNeighbors) {
              const status = clustered.get(neighborId)
              if (status === undefined || status === -1) {
                clustered.set(neighborId, currentClusterId)
                if (!clusterMembers.includes(neighborId)) {
                  clusterMembers.push(neighborId)
                }
                queue.push(neighborId)
              }
            }
          }
        }
      }
      return clusterMembers
    }

    // Try several profiles in memory and keep the one giving the most balanced clusters
    // (about 5), unless the caller fixed the parameters.
    const searchConfigs = [
      { eps: 0.28, minSize: 2 }, // Default
      { eps: 0.25, minSize: 2 }, // Slightly stricter clusters
      { eps: 0.3, minSize: 2 }, // Slightly looser clusters
      { eps: 0.22, minSize: 2 }, // Highly strict semantic grouping
      { eps: 0.18, minSize: 2 }, // Extremely strict semantic grouping
      { eps: 0.25, minSize: 1 }, // Ultra-tight pairs of notes (e.g. Persian notes)
      { eps: 0.22, minSize: 1 }, // Stricter capture for ultra-tight pairs of notes
      { eps: 0.28, minSize: 3 }, // Min 3 notes clusters
      { eps: 0.25, minSize: 3 }, // Strict min 3 notes clusters
      { eps: 0.32, minSize: 2 }, // Looser clusters
      { eps: 0.35, minSize: 2 }, // Very loose clusters (only if notes are extremely diverse)
    ]

    let bestClusters: ClusterResult[] = []
    let bestClustered = new Map<string, number>()

    const configsToRun =
      options.epsilon !== undefined || options.minClusterSize !== undefined
        ? [{ eps: options.epsilon ?? 0.28, minSize: options.minClusterSize ?? 2 }]
        : searchConfigs

    for (const config of configsToRun) {
      const visited = new Set<string>()
      const clustered = new Map<string, number>() // noteId -> clusterId
      const clusterResults: ClusterResult[] = []
      let currentClusterId = 0

      // Core DBSCAN loop
      for (const noteId of allNoteIds) {
        if (visited.has(noteId)) continue
        visited.add(noteId)

        const neighbors = findNeighborsInMemory(noteId, config.eps)
        if (neighbors.length < config.minSize) {
          clustered.set(noteId, -1)
          continue
        }

        // Found a new cluster core node
        clustered.set(noteId, currentClusterId)
        const clusterMembers = expandClusterInMemory(
          noteId,
          neighbors,
          currentClusterId,
          visited,
          clustered,
          config.eps,
          config.minSize,
        )

        if (clusterMembers.length >= config.minSize && currentClusterId < maxClusters) {
          clusterResults.push({
            clusterId: currentClusterId,
            noteIds: clusterMembers,
          })
          currentClusterId++
        } else {
          for (const memberId of clusterMembers) {
            clustered.set(memberId, -1)
          }
        }
      }

      // Evaluate the quality of this configuration
      // We ideally want between 3 and 7 clusters for perfect UI representation on '/insights'.
      const numClusters = clusterResults.length
      const largestClusterSize = clusterResults.reduce(
        (max, c) => Math.max(max, c.noteIds.length),
        0,
      )
      const hasGiantCluster = largestClusterSize > allNoteIds.length * 0.7 // Giant cluster absorbing >70% of notes

      if (numClusters >= 3 && numClusters <= 8 && !hasGiantCluster) {
        bestClusters = clusterResults
        bestClustered = clustered
        break // We found an optimal setup, stop search immediately!
      }

      // Otherwise, save the one with the best number of clusters closer to 5
      if (
        bestClusters.length === 0 ||
        Math.abs(numClusters - 5) < Math.abs(bestClusters.length - 5) ||
        (bestClusters.length === 1 && numClusters > 1)
      ) {
        bestClusters = clusterResults
        bestClustered = clustered
      }
    }

    // Pair up isolated notes: two notes left as noise that are very close
    // (cosine distance <= 0.22, i.e. similarity >= 78%) form their own micro-cluster.
    const noiseNoteIds = allNoteIds.filter((id) => bestClustered.get(id) === -1)
    const processedPairs = new Set<string>()

    for (const idA of noiseNoteIds) {
      if (processedPairs.has(idA)) continue
      const vecA = embeddingMap.get(idA)
      if (!vecA) continue

      let bestPairId: string | null = null
      let bestPairDist = 1.0

      for (const idB of noiseNoteIds) {
        if (idA === idB || processedPairs.has(idB)) continue
        const vecB = embeddingMap.get(idB)
        if (!vecB) continue

        const similarity = this.calculateCosineSimilarityInMemory(vecA, vecB)
        const distance = 1 - similarity

        if (distance <= 0.22 && distance < bestPairDist) {
          bestPairDist = distance
          bestPairId = idB
        }
      }

      if (bestPairId) {
        const newCid = bestClusters.length
        if (newCid < maxClusters) {
          bestClusters.push({
            clusterId: newCid,
            noteIds: [idA, bestPairId],
          })
          bestClustered.set(idA, newCid)
          bestClustered.set(bestPairId, newCid)
          processedPairs.add(idA)
          processedPairs.add(bestPairId)
        }
      }
    }

    // Noise count after pairing
    const finalNoiseCount = Array.from(bestClustered.values()).filter((id) => id === -1).length

    // In-memory helper to calculate membership score
    const calculateMembershipScoreInMemory = (noteId: string, memberIds: string[]): number => {
      if (memberIds.length <= 1) return 1.0
      const vecA = embeddingMap.get(noteId)
      if (!vecA) return 0.0

      let totalSim = 0.0
      let count = 0
      memberIds.forEach((mId) => {
        if (mId === noteId) return
        const vecB = embeddingMap.get(mId)
        if (vecB) {
          totalSim += this.calculateCosineSimilarityInMemory(vecA, vecB)
          count++
        }
      })
      return count > 0 ? totalSim / count : 1.0
    }

    // Membership scores
    const clusteredNotes: ClusteredNote[] = []
    for (const [noteId, cid] of bestClustered.entries()) {
      if (cid === -1) continue // skip noise

      const cluster = bestClusters[cid]
      if (!cluster) continue

      const score = calculateMembershipScoreInMemory(noteId, cluster.noteIds)
      clusteredNotes.push({
        noteId,
        clusterId: cid,
        membershipScore: score,
        isCentral: false, // set below
      })
    }

    // Central notes of each cluster: score >= mean
    bestClusters.forEach((cluster, cid) => {
      const membersOfThisCluster = clusteredNotes.filter((cn) => cn.clusterId === cid)
      if (membersOfThisCluster.length === 0) return

      const meanScore =
        membersOfThisCluster.reduce((sum, cn) => sum + cn.membershipScore, 0) /
        membersOfThisCluster.length
      membersOfThisCluster.forEach((cn) => {
        cn.isCentral = cn.membershipScore >= meanScore
      })
    })

    return {
      clusters: bestClusters,
      clusteredNotes,
      noiseCount: finalNoiseCount,
    }
  }

  /**
   * Get the N most central notes from a cluster for naming purposes.
   * Falls back to any members ranked by membershipScore if none marked central.
   */
  async getCentralNotes(
    clusterId: number,
    userId: string,
    n: number = 5,
  ): Promise<Array<{ noteId: string; title: string | null; content: string }>> {
    const central = await prisma.$queryRawUnsafe<
      Array<{ noteId: string; title: string | null; content: string }>
    >(
      `SELECT n.id AS "noteId", n.title, n.content
       FROM "ClusterMember" cm
       INNER JOIN "Note" n ON n.id = cm."noteId"
       WHERE cm."clusterId" = $1
         AND cm."userId" = $2
         AND cm."isCentral" = true
       ORDER BY cm."membershipScore" DESC
       LIMIT $3`,
      clusterId,
      userId,
      n,
    )
    if (central.length > 0) return central

    return prisma.$queryRawUnsafe<Array<{ noteId: string; title: string | null; content: string }>>(
      `SELECT n.id AS "noteId", n.title, n.content
       FROM "ClusterMember" cm
       INNER JOIN "Note" n ON n.id = cm."noteId"
       WHERE cm."clusterId" = $1
         AND cm."userId" = $2
       ORDER BY cm."membershipScore" DESC
       LIMIT $3`,
      clusterId,
      userId,
      n,
    )
  }

  /**
   * Save clustering results to database.
   */
  async saveClusteringResults(
    userId: string,
    results: { clusters: ClusterResult[]; clusteredNotes: ClusteredNote[] },
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      // Clear existing clusters for this user
      await tx.$executeRawUnsafe(`DELETE FROM "ClusterMember" WHERE "userId" = $1`, userId)
      await tx.$executeRawUnsafe(`DELETE FROM "NoteCluster" WHERE "userId" = $1`, userId)

      // Insert new clusters
      for (const cluster of results.clusters) {
        await tx.noteCluster.create({
          data: {
            userId,
            clusterId: cluster.clusterId,
            name: cluster.name,
            noteCount: cluster.noteIds.length,
            lastCalculated: new Date(),
          },
        })
      }

      // Insert cluster members
      for (const clusteredNote of results.clusteredNotes) {
        await tx.clusterMember.create({
          data: {
            userId,
            noteId: clusteredNote.noteId,
            clusterId: clusteredNote.clusterId,
            membershipScore: clusteredNote.membershipScore,
            isCentral: clusteredNote.isCentral,
          },
        })
      }
    })
  }

  isPlaceholderClusterName(name: string | null | undefined): boolean {
    if (!name || !name.trim()) return true
    return /^(cluster|theme|thème)\s*\d+$/i.test(name.trim())
  }

  private heuristicNameFromNotes(
    notes: Array<{ title: string | null; content: string }>,
    clusterId: number,
  ): string {
    for (const note of notes) {
      const title = note.title?.trim()
      if (title && title.length >= 3) {
        return title.length > 48 ? `${title.slice(0, 45)}…` : title
      }
    }
    const snippet = notes[0]?.content?.replace(/<[^>]+>/g, ' ').trim()
    if (snippet && snippet.length >= 3) {
      return snippet.length > 48 ? `${snippet.slice(0, 45)}…` : snippet
    }
    return `Theme ${clusterId}`
  }

  /**
   * Name a cluster from in-memory notes (does NOT require ClusterMember rows in DB).
   * Critical: POST /api/clusters used to call generateClusterName *before* save → empty centrals → "Cluster 15".
   */
  async generateClusterNameFromNotes(
    notes: Array<{ title: string | null; content: string }>,
    clusterId: number,
    userId?: string,
  ): Promise<string> {
    if (notes.length === 0) {
      return this.heuristicNameFromNotes(notes, clusterId)
    }

    const notesText = notes
      .slice(0, 5)
      .map(
        (note, i) =>
          `${i + 1}. "${note.title || 'Untitled'}" - ${note.content.replace(/<[^>]+>/g, ' ').slice(0, 100)}...`,
      )
      .join('\n')

    const systemPrompt =
      "You group notes by subject. Read the notes and name the subject they share: 2 to 6 clear words, written in the language of the notes (English notes get an English name, French notes a French one). Reply with the name only: no quotation marks, no final punctuation, no explanation, and never 'Cluster 12'."

    const userPrompt = `Notes that belong together:\n\n${notesText}\n\nName of their common subject, in the language of these notes:`

    try {
      const runLlm = async () => {
        const config = await getSystemConfig()
        const provider = getChatProvider(config)
        const response = await provider.chat([{ role: 'user', content: userPrompt }], systemPrompt)
        return response.text
          .trim()
          .replace(/^["«]|["»]$/g, '')
          .slice(0, 50)
      }

      const named = userId
        ? await runWithAiUsage({ userId, feature: 'reformulate' }, runLlm)
        : await runLlm()
      if (this.isPlaceholderClusterName(named)) {
        return this.heuristicNameFromNotes(notes, clusterId)
      }
      return named || this.heuristicNameFromNotes(notes, clusterId)
    } catch {
      return this.heuristicNameFromNotes(notes, clusterId)
    }
  }

  /**
   * Generate a name for a cluster using the LLM (after members are saved).
   */
  async generateClusterName(clusterId: number, userId: string): Promise<string> {
    const centralNotes = await this.getCentralNotes(clusterId, userId, 5)
    return this.generateClusterNameFromNotes(centralNotes, clusterId, userId)
  }

  displayName(name: string | null | undefined, clusterId: number): string {
    if (this.isPlaceholderClusterName(name)) return `Theme ${clusterId}`
    return name!.trim()
  }

  /**
   * Name clusters from in-memory results (before or without depending on DB members).
   * Prefer central notes when available.
   */
  async nameClustersFromResults(
    userId: string,
    results: { clusters: ClusterResult[]; clusteredNotes: ClusteredNote[] },
    options?: { useAi?: boolean },
  ): Promise<void> {
    const allNoteIds = [...new Set(results.clusteredNotes.map((n) => n.noteId))]
    const notes = allNoteIds.length
      ? await prisma.note.findMany({
          where: { id: { in: allNoteIds }, userId },
          select: { id: true, title: true, content: true },
        })
      : []
    const byId = new Map(notes.map((n) => [n.id, n]))

    for (const cluster of results.clusters) {
      const members = results.clusteredNotes.filter((n) => n.clusterId === cluster.clusterId)
      const preferred = members.filter((n) => n.isCentral)
      const ordered = (preferred.length > 0 ? preferred : members)
        .sort((a, b) => b.membershipScore - a.membershipScore)
        .slice(0, 5)
      const notePayload = ordered
        .map((m) => byId.get(m.noteId))
        .filter((n): n is { id: string; title: string | null; content: string } => Boolean(n))
        .map((n) => ({ title: n.title, content: n.content }))

      cluster.name =
        options?.useAi === false
          ? this.heuristicNameFromNotes(notePayload, cluster.clusterId)
          : await this.generateClusterNameFromNotes(notePayload, cluster.clusterId, userId)
    }
  }

  /**
   * Rename clusters that still have null / "Cluster N" placeholders.
   * Defaults to fast heuristic titles (central note titles) — no LLM on page load.
   * Pass useAi: true from cron/admin if needed; normal POST already names via nameClustersFromResults.
   */
  async ensureClusterNames(userId: string, options?: { useAi?: boolean }): Promise<void> {
    const clusters = await prisma.noteCluster.findMany({
      where: { userId },
      select: { clusterId: true, name: true },
    })
    for (const cluster of clusters) {
      if (!this.isPlaceholderClusterName(cluster.name)) continue
      const name = options?.useAi
        ? await this.generateClusterName(cluster.clusterId, userId)
        : this.heuristicNameFromNotes(
            await this.getCentralNotes(cluster.clusterId, userId, 5),
            cluster.clusterId,
          )
      await prisma.noteCluster.updateMany({
        where: { userId, clusterId: cluster.clusterId },
        data: { name },
      })
    }
  }

  /**
   * Current clusterId → human name map (never "Cluster N").
   */
  async getClusterNameMap(userId: string): Promise<Map<number, string>> {
    await this.ensureClusterNames(userId)
    const clusters = await prisma.noteCluster.findMany({
      where: { userId },
      select: { clusterId: true, name: true },
    })
    return new Map(clusters.map((c) => [c.clusterId, this.displayName(c.name, c.clusterId)]))
  }

  /**
   * Check if recalculation is needed based on data change percentage.
   */
  async shouldRecalculate(userId: string): Promise<boolean> {
    const lastCluster = await prisma.noteCluster.findFirst({
      where: { userId },
      orderBy: { lastCalculated: 'desc' },
    })

    if (!lastCluster) return true

    // Count notes modified since last calculation
    const modifiedCount = await prisma.note.count({
      where: {
        userId,
        OR: [
          { updatedAt: { gt: lastCluster.lastCalculated } },
          { contentUpdatedAt: { gt: lastCluster.lastCalculated } },
        ],
      },
    })

    const totalNotes = await prisma.note.count({
      where: { userId, trashedAt: null },
    })

    if (totalNotes === 0) return false

    const changePercentage = modifiedCount / totalNotes
    return changePercentage > 0.05 // More than 5% changed
  }

  /** Clusters saved in the database, stale ones included. */
  async getStoredClusters(userId: string): Promise<{
    clusters: ClusterResult[]
    stale: boolean
    lastCalculated: Date | null
  } | null> {
    const clusters = await prisma.noteCluster.findMany({
      where: { userId },
      orderBy: { clusterId: 'asc' },
    })

    if (clusters.length === 0) return null

    const stale = await this.shouldRecalculate(userId)
    const lastCalculated = clusters.reduce<Date | null>((latest, c) => {
      if (!c.lastCalculated) return latest
      return !latest || c.lastCalculated > latest ? c.lastCalculated : latest
    }, null)

    const result: ClusterResult[] = []
    for (const cluster of clusters) {
      const members = await prisma.clusterMember.findMany({
        where: { clusterId: cluster.clusterId, userId },
        select: { noteId: true },
      })

      result.push({
        clusterId: cluster.clusterId,
        noteIds: members.map((m) => m.noteId),
        name: this.displayName(cluster.name, cluster.clusterId),
      })
    }

    return { clusters: result, stale, lastCalculated }
  }
}

export const clusteringService = new ClusteringService()
