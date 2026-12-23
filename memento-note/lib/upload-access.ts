import { readFile } from 'fs/promises'
import path from 'path'
import { Prisma } from '@prisma/client'
import { prisma } from './prisma'

const NOTES_UPLOAD_ROOT = path.join(process.cwd(), 'data', 'uploads', 'notes')

type UploadMeta = {
  userId: string
  createdAt: number
}

/**
 * Canonical URL form:
 *   /uploads/notes/{userId}/{filename}  ← preferred (ownership in path)
 * Legacy:
 *   /uploads/notes/{filename}           ← meta sidecar or note content
 */

function uploadMetaPathForRelative(relativeUnderNotes: string): string {
  // relativeUnderNotes e.g. "userId/uuid.png" or "uuid.png"
  return path.join(NOTES_UPLOAD_ROOT, `${relativeUnderNotes}.meta.json`)
}

export async function writeUploadMeta(relativeUnderNotes: string, userId: string): Promise<void> {
  const { writeFile, mkdir } = await import('fs/promises')
  const full = uploadMetaPathForRelative(relativeUnderNotes)
  await mkdir(path.dirname(full), { recursive: true })
  const meta: UploadMeta = { userId, createdAt: Date.now() }
  await writeFile(full, JSON.stringify(meta), 'utf8')
}

async function readUploadMeta(relativeUnderNotes: string): Promise<UploadMeta | null> {
  try {
    const raw = await readFile(uploadMetaPathForRelative(relativeUnderNotes), 'utf8')
    const parsed = JSON.parse(raw) as UploadMeta
    if (parsed?.userId && typeof parsed.userId === 'string') return parsed
    return null
  } catch {
    return null
  }
}

/**
 * @param pathSegments path after `/uploads/` e.g. `['notes', userId, 'file.png']` or `['notes', 'file.png']`
 */
export async function canAccessUploadedNoteImage(
  pathSegments: string[],
  userId: string | null | undefined,
): Promise<boolean> {
  if (pathSegments.length < 2 || pathSegments[0] !== 'notes') return false

  // notes/{userId}/{filename}
  if (pathSegments.length >= 3) {
    const ownerId = pathSegments[1]
    const filename = pathSegments[pathSegments.length - 1]
    const relative = pathSegments.slice(1).join('/') // userId/file.png
    const imagePath = `/uploads/notes/${relative}`

    // 1) Path ownership — definitive for new uploads
    if (userId && ownerId === userId) return true

    // 2) Meta (redundant but safe)
    if (userId) {
      const meta = await readUploadMeta(relative)
      if (meta?.userId === userId) return true
    }

    // 3) Public note embeds this URL
    const published = await noteContainsImage({ imagePath, filename, isPublic: true })
    if (published) return true

    // 3b) A public notebook site shows it (its snapshot, or its live notes for older sites)
    if (await siteContainsImage(imagePath)) return true

    if (!userId) return false

    // 4) Private note of the user, or shared with them, embeds this URL
    return noteContainsImage({ imagePath, filename, userId })
  }

  // Legacy: notes/{filename}
  const filename = pathSegments[1]
  const imagePath = `/uploads/notes/${filename}`

  if (userId) {
    const meta = await readUploadMeta(filename)
    if (meta?.userId === userId) return true
  }

  const published = await noteContainsImage({ imagePath, filename, isPublic: true })
  if (published) return true
  if (await siteContainsImage(imagePath)) return true

  if (!userId) return false
  return noteContainsImage({ imagePath, filename, userId })
}

/**
 * The picture is shown by a notebook site that is online: in its snapshot (what visitors see), or, for a site
 * published before snapshots, in one of the notes it lists.
 */
async function siteContainsImage(imagePath: string): Promise<boolean> {
  // strpos, not LIKE: a file name may hold `_` or `%`
  const inSnapshot = await prisma.$queryRaw<Array<{ one: number }>>(Prisma.sql`
    SELECT 1 AS one FROM "NotebookSite"
    WHERE "isPublic" = true AND "snapshot" IS NOT NULL AND strpos("snapshot"::text, ${imagePath}) > 0
    LIMIT 1
  `)
  if (inSnapshot.length > 0) return true

  const legacy = await prisma.note.findMany({
    where: {
      trashedAt: null,
      isArchived: false,
      content: { contains: imagePath },
      notebook: {
        trashedAt: null,
        site: { is: { isPublic: true, snapshot: { equals: Prisma.DbNull } } },
      },
    },
    select: {
      id: true,
      userId: true,
      notebook: { select: { userId: true, site: { select: { selectedNoteIds: true } } } },
    },
    take: 20,
  })
  return legacy.some((note) => {
    if (!note.notebook || note.userId !== note.notebook.userId) return false
    try {
      const ids = JSON.parse(note.notebook.site?.selectedNoteIds ?? '[]')
      // no explicit selection: the old page showed every note of the notebook
      return Array.isArray(ids) && (ids.length === 0 || ids.includes(note.id))
    } catch {
      return false
    }
  })
}

async function noteContainsImage(opts: {
  imagePath: string
  filename: string
  userId?: string
  isPublic?: boolean
}): Promise<boolean> {
  // Match full URL only (not bare filename) to avoid accidental cross-access
  const where: Record<string, unknown> = {
    trashedAt: null,
    OR: [
      { content: { contains: opts.imagePath } },
      // a published page shows its snapshot, which may still hold a picture the note has since lost
      { publishedContent: { contains: opts.imagePath } },
      { images: { contains: opts.imagePath } },
      // images JSON sometimes stored without leading path prefix
      { images: { contains: opts.filename } },
    ],
  }
  if (opts.isPublic) where.isPublic = true
  if (opts.userId) {
    where.AND = [
      {
        OR: [
          { userId: opts.userId },
          { shares: { some: { userId: opts.userId, status: 'accepted' } } },
        ],
      },
    ]
  }

  const row = await prisma.note.findFirst({
    where,
    select: { id: true },
  })
  return !!row
}
