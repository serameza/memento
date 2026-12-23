import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { auth } from '@/auth'
import { documentIngestionService } from '@/lib/ai/services/document-ingestion.service'
import { hasPersistedAiConsent } from '@/lib/consent/server-consent'
import {
  ATTACHMENT_TYPES,
  MAX_ATTACHMENT_SIZE,
  resolveAttachmentKind,
} from '@/lib/attachments/file-types'
import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { refuseDemoUpload } from '@/lib/demo/restrictions'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const refused = await refuseDemoUpload(request, session.user.id)
  if (refused) return refused

  try {
    const { id: noteId } = await params

    const note = await prisma.note.findFirst({
      where: { id: noteId, userId: session.user.id, trashedAt: null },
    })
    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File | null
    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    if (file.size > MAX_ATTACHMENT_SIZE) {
      return NextResponse.json({ error: 'File too large (max 20MB)' }, { status: 400 })
    }

    const kind = resolveAttachmentKind(file.name, file.type)
    if (!kind) {
      return NextResponse.json(
        { error: 'Unsupported file type (PDF, Word, Excel, PowerPoint, TXT, Markdown or CSV)' },
        { status: 400 },
      )
    }
    const { extension, mimeType } = ATTACHMENT_TYPES[kind]
    // Display name only: never used to build a path. Keep the base name, bounded in length.
    const fileName = (file.name.split(/[\\/]/).pop() || `document.${extension}`).slice(0, 200)

    const dir = path.join(process.cwd(), 'data', 'uploads', 'attachments', noteId)
    fs.mkdirSync(dir, { recursive: true })
    const fileId = randomUUID()
    const filePath = path.join(dir, `${fileId}.${extension}`)
    fs.writeFileSync(filePath, Buffer.from(await file.arrayBuffer()))

    const attachment = await prisma.noteAttachment.create({
      data: {
        noteId,
        fileName,
        fileType: mimeType,
        fileSize: file.size,
        filePath,
        mimeType,
        status: 'pending',
      },
    })

    // Text extraction sends the document to the embedding provider: only with AI consent (same
    // rule as the importers). Without it the file is attached, opens and downloads, but is not
    // searchable until the user accepts AI processing and re-indexes.
    if (await hasPersistedAiConsent(session.user.id)) {
      setImmediate(() => {
        documentIngestionService.ingest(attachment.id).catch((err) => {
          console.error('Document ingestion failed:', err)
        })
      })
    }

    return NextResponse.json({ success: true, data: attachment }, { status: 201 })
  } catch (error) {
    console.error('Error uploading attachment:', error)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { id: noteId } = await params

    const note = await prisma.note.findFirst({
      where: { id: noteId, userId: session.user.id, trashedAt: null },
    })
    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 })
    }

    const attachments = await prisma.noteAttachment.findMany({
      where: { noteId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        fileName: true,
        fileSize: true,
        mimeType: true,
        status: true,
        pageCount: true,
        error: true,
        createdAt: true,
      },
    })

    return NextResponse.json({ success: true, data: attachments })
  } catch (error) {
    console.error('Error fetching attachments:', error)
    return NextResponse.json({ error: 'Failed to fetch attachments' }, { status: 500 })
  }
}
