import { mkdir, writeFile } from 'fs/promises'
import path from 'path'
import { randomUUID } from 'crypto'
import sharp from 'sharp'
import PQueue from 'p-queue'
import prisma from '@/lib/prisma'
import { sanitizeRichHtml } from '@/lib/sanitize-content'
import { writeUploadMeta } from '@/lib/upload-access'
import { syncNoteLabels } from '@/lib/notes/sync-note-labels'
import { hasPersistedAiConsent } from '@/lib/consent/server-consent'
import { reindexNoteNow } from '@/lib/embeddings'
import { documentIngestionService } from '@/lib/ai/services/document-ingestion.service'
import { ASSET_PLACEHOLDER_PREFIX, type ImportedAsset, type ImportedNote } from './types'

const MAX_IMAGE_BYTES = 15 * 1024 * 1024
/** Same limit as app/api/notes/[id]/attachments (PDF only, 20 MB). */
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024

interface ImportSummary {
  created: number
  notebooks: string[]
  imagesStored: number
  imagesSkipped: number
  attachmentsStored: number
  attachmentsSkipped: number
  failed: number
}

/** Background indexing shared by all imports: a 3 000-note import must not hit the provider at once. */
const indexingQueue = new PQueue({ concurrency: 2 })
/** Attachment text extraction + embeddings, one at a time during bulk imports. */
const attachmentQueue = new PQueue({ concurrency: 1 })

/**
 * Stores an image for `userId` under the owner's upload folder. The image is decoded and
 * re-encoded by sharp, so only real images are kept (no polyglot files).
 */
async function storeImage(userId: string, asset: ImportedAsset): Promise<string | null> {
  if (asset.data.length === 0 || asset.data.length > MAX_IMAGE_BYTES) return null
  let output: Buffer
  let ext: string
  try {
    const image = sharp(asset.data, { animated: false }).rotate()
    const meta = await image.metadata()
    if (meta.format === 'png') {
      output = await image.png().toBuffer()
      ext = '.png'
    } else {
      output = await image.webp({ quality: 85 }).toBuffer()
      ext = '.webp'
    }
  } catch {
    return null
  }
  const filename = `${randomUUID()}${ext}`
  const dir = path.join(process.cwd(), 'data', 'uploads', 'notes', userId)
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, filename), output)
  await writeUploadMeta(`${userId}/${filename}`, userId)
  return `/uploads/notes/${userId}/${filename}`
}

function isPdf(asset: ImportedAsset): boolean {
  return asset.data.subarray(0, 1024).includes('%PDF-')
}

/**
 * Stores a file as a NoteAttachment of `noteId`, exactly like the attachments API does
 * (data/uploads/attachments/<noteId>/<uuid>.pdf, status "pending", then text extraction).
 * Only PDFs up to 20 MB are accepted, as in the API.
 */
async function storeAttachment(
  noteId: string,
  asset: ImportedAsset,
  indexable: boolean,
): Promise<boolean> {
  if (asset.data.length === 0 || asset.data.length > MAX_ATTACHMENT_BYTES || !isPdf(asset))
    return false
  const dir = path.join(process.cwd(), 'data', 'uploads', 'attachments', noteId)
  await mkdir(dir, { recursive: true })
  const filePath = path.join(dir, `${randomUUID()}.pdf`)
  await writeFile(filePath, asset.data)
  const baseName = (asset.fileName || 'document').replace(/[\\/"\r\n]+/g, '_').slice(0, 200)
  const attachment = await prisma.noteAttachment.create({
    data: {
      noteId,
      fileName: /\.pdf$/i.test(baseName) ? baseName : `${baseName}.pdf`,
      fileType: 'application/pdf',
      fileSize: asset.data.length,
      filePath,
      mimeType: 'application/pdf',
      status: 'pending',
    },
    select: { id: true },
  })
  // Text extraction sends the document to the embedding provider: only with AI consent. Without
  // it the PDF is still attached (opens and downloads), just not searchable.
  if (!indexable) return true
  void attachmentQueue.add(() =>
    documentIngestionService.ingest(attachment.id).catch((err) => {
      console.error('Document ingestion failed:', err)
    }),
  )
  return true
}

async function resolveNotebookId(
  userId: string,
  name: string | undefined,
  cache: Map<string, string>,
): Promise<string | null> {
  const label = name?.trim().slice(0, 120)
  if (!label) return null
  const cached = cache.get(label)
  if (cached) return cached
  const existing = await prisma.notebook.findFirst({
    where: { userId, name: label, trashedAt: null },
    select: { id: true },
  })
  const id = existing
    ? existing.id
    : (
        await prisma.notebook.create({
          data: { userId, name: label, order: await prisma.notebook.count({ where: { userId } }) },
          select: { id: true },
        })
      ).id
  cache.set(label, id)
  return id
}

/** Saves parsed notes for `userId`: notebooks, images, sanitized HTML, labels, then indexing. */
export async function saveImportedNotes(
  userId: string,
  notes: ImportedNote[],
): Promise<ImportSummary> {
  const summary: ImportSummary = {
    created: 0,
    notebooks: [],
    imagesStored: 0,
    imagesSkipped: 0,
    attachmentsStored: 0,
    attachmentsSkipped: 0,
    failed: 0,
  }
  const notebookCache = new Map<string, string>()
  const indexable = await hasPersistedAiConsent(userId)

  for (const note of notes) {
    try {
      let html = note.html
      for (const asset of note.assets) {
        const placeholder = `${ASSET_PLACEHOLDER_PREFIX}${asset.key}`
        if (!html.includes(placeholder)) continue
        const url = await storeImage(userId, asset)
        if (url) summary.imagesStored++
        else summary.imagesSkipped++
        html = html.split(placeholder).join(url ?? '')
      }
      // Placeholders must be resolved before sanitizing: unknown URL schemes are dropped.
      html = sanitizeRichHtml(html).replace(/<img[^>]*src=""[^>]*>/g, '')

      const notebookId = await resolveNotebookId(userId, note.notebook, notebookCache)
      const created = await prisma.note.create({
        data: {
          userId,
          title: note.title.slice(0, 500),
          content: html,
          type: 'richtext',
          notebookId,
          ...(note.createdAt ? { createdAt: note.createdAt } : {}),
          ...(note.updatedAt ? { contentUpdatedAt: note.updatedAt } : {}),
        },
        select: { id: true, title: true, content: true },
      })
      if (note.tags.length > 0) {
        await syncNoteLabels(created.id, note.tags, notebookId, userId)
      }
      for (const attachment of note.attachments ?? []) {
        try {
          if (await storeAttachment(created.id, attachment, indexable)) summary.attachmentsStored++
          else summary.attachmentsSkipped++
        } catch (err) {
          summary.attachmentsSkipped++
          console.error('[import] attachment failed:', err)
        }
      }
      // Keep the original modification date (the label sync above bumps @updatedAt): imported notes
      // stay in their place in the chronology instead of all showing « today ».
      const originalUpdatedAt = note.updatedAt ?? note.createdAt
      if (originalUpdatedAt) {
        await prisma.$executeRaw`UPDATE "Note" SET "updatedAt" = ${originalUpdatedAt} WHERE id = ${created.id}`
      }
      summary.created++
      if (indexable) {
        void indexingQueue.add(() => reindexNoteNow(created.id, created.title, created.content))
      }
    } catch (err) {
      summary.failed++
      console.error('[import] note failed:', err)
    }
  }

  summary.notebooks = [...notebookCache.keys()]
  return summary
}
