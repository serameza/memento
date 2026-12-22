/**
 * Embedding Service
 * Generates vector embeddings for semantic search and similarity analysis.
 * Stores embeddings as native pgvector in PostgreSQL.
 */

import { withAiProviderFallback } from '../fallback'
import { getSystemConfig } from '@/lib/config'
import { prisma } from '@/lib/prisma'
import {
  meanPoolEmbeddingVectors,
  prepareNoteTextForEmbedding,
  prepareTextForEmbedding,
  splitPlainTextForEmbeddingChunks,
} from '@/lib/text/plain-text'

interface EmbeddingResult {
  embedding: number[]
  model: string
  dimension: number
  /** Plain-text characters indexed */
  indexedChars?: number
  /** API chunks used */
  chunkCount?: number
}

/** Size of the `vector` columns of the database. */
const VECTOR_DIMENSIONS = 1536

/**
 * Local models give shorter vectors (768 for nomic-embed-text): zeros fill them up to the size of the
 * column, which changes neither cosine nor Euclidean distances between vectors of the same model.
 */
function fitVectorColumn(vector: number[]): number[] {
  if (vector.length === 0 || vector.length === VECTOR_DIMENSIONS) return vector
  if (vector.length > VECTOR_DIMENSIONS) {
    throw new Error(
      `The embedding model returns ${vector.length} dimensions; the database stores ${VECTOR_DIMENSIONS} at most. Choose another embedding model.`,
    )
  }
  return [...vector, ...new Array<number>(VECTOR_DIMENSIONS - vector.length).fill(0)]
}

class EmbeddingService {
  prepareTextForEmbedding(content: string): string {
    return prepareTextForEmbedding(content)
  }

  private async embedPlainText(plain: string): Promise<number[]> {
    const config = await getSystemConfig()
    return fitVectorColumn(
      await withAiProviderFallback('embedding', config, (provider) =>
        provider.getEmbeddings(plain),
      ),
    )
  }

  /** Embed one text and return the raw vector (chunks, queries…). */
  async embedText(text: string): Promise<number[]> {
    if (!text || text.trim().length === 0) {
      throw new Error('Cannot generate embedding for empty text')
    }
    const plain = prepareTextForEmbedding(text)
    return this.embedPlainText(plain)
  }

  /**
   * Embedding of a whole note (title + body), in several chunks when it exceeds the API window,
   * then averaged so that no content is lost.
   */
  async generateNoteEmbedding(
    title: string | null | undefined,
    content: string,
  ): Promise<EmbeddingResult> {
    const plain = prepareNoteTextForEmbedding(title, content)
    if (!plain.trim()) {
      throw new Error('Cannot generate embedding for empty note')
    }

    const chunks = splitPlainTextForEmbeddingChunks(plain)
    const vectors = await Promise.all(chunks.map((chunk) => this.embedPlainText(chunk)))
    const embedding = meanPoolEmbeddingVectors(vectors)

    return {
      embedding,
      model: 'text-embedding-3-small',
      dimension: embedding.length,
      indexedChars: plain.length,
      chunkCount: chunks.length,
    }
  }

  /** Embedding of a short search query. */
  async generateEmbedding(text: string): Promise<EmbeddingResult> {
    if (!text || text.trim().length === 0) {
      throw new Error('Cannot generate embedding for empty text')
    }

    const plain = prepareTextForEmbedding(text)
    const embedding = await this.embedPlainText(plain)

    return {
      embedding,
      model: 'text-embedding-3-small',
      dimension: embedding.length,
      indexedChars: plain.length,
      chunkCount: 1,
    }
  }

  async generateBatchEmbeddings(texts: string[]): Promise<EmbeddingResult[]> {
    if (!texts || texts.length === 0) return []

    const validTexts = texts
      .filter((t) => t && t.trim().length > 0)
      .map((t) => prepareTextForEmbedding(t))
    if (validTexts.length === 0) return []

    try {
      const embeddings = await Promise.all(validTexts.map((text) => this.embedPlainText(text)))

      return embeddings.map((embedding, i) => ({
        embedding,
        model: 'text-embedding-3-small',
        dimension: embedding.length,
        indexedChars: validTexts[i].length,
        chunkCount: 1,
      }))
    } catch (error) {
      console.error('Error generating batch embeddings:', error)
      throw error
    }
  }

  toVectorString(embedding: number[]): string {
    return `[${embedding.join(',')}]`
  }

  fromVectorString(vec: string): number[] {
    if (Array.isArray(vec)) return vec
    if (!vec || typeof vec !== 'string') return []
    return vec.replace(/^\[/, '').replace(/\]$/, '').split(',').map(Number)
  }

  async getDbDimension(): Promise<number | null> {
    try {
      const result: Array<{ dim: number | null }> = await prisma.$queryRawUnsafe(
        `SELECT a.atttypmod AS dim FROM pg_attribute a JOIN pg_class c ON a.attrelid = c.oid WHERE c.relname = 'NoteEmbedding' AND a.attname = 'embedding'`,
      )
      return result[0]?.dim ?? null
    } catch {
      return null
    }
  }

  async getModelDimension(): Promise<number | null> {
    try {
      const { dimension } = await this.generateEmbedding('dimension test')
      return dimension
    } catch {
      return null
    }
  }

  shouldRegenerateEmbedding(
    _noteContent: string,
    _lastEmbeddingContent: string | null,
    lastAnalysis: Date | null,
    options?: { force?: boolean; isClip?: boolean },
  ): boolean {
    if (options?.force) return true
    if (options?.isClip) return true
    if (!lastAnalysis) return true
    const daysSinceAnalysis = (Date.now() - lastAnalysis.getTime()) / (1000 * 60 * 60 * 24)
    return daysSinceAnalysis > 7
  }
}

export const embeddingService = new EmbeddingService()
