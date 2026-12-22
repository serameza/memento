import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { auth } from '@/auth'
import { ATTACHMENT_TYPES, kindFromPath } from '@/lib/attachments/file-types'
import { documentIngestionService } from '@/lib/ai/services/document-ingestion.service'
import { hasPersistedAiConsent } from '@/lib/consent/server-consent'
import fs from 'fs'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; attachmentId: string }> },
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { id: noteId, attachmentId } = await params

    const download = request.nextUrl.searchParams.get('download')

    const attachment = await prisma.noteAttachment.findFirst({
      where: { id: attachmentId, noteId, note: { userId: session.user.id } },
      include: download
        ? undefined
        : {
            chunks: {
              select: { id: true, chunkIndex: true, pageNumber: true },
              orderBy: { chunkIndex: 'asc' },
            },
          },
    })

    if (!attachment) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    if (download) {
      if (!fs.existsSync(attachment.filePath)) {
        return NextResponse.json({ error: 'File not found' }, { status: 404 })
      }
      const fileBuffer = fs.readFileSync(attachment.filePath)
      // PDFs open inline (viewer); every other format is downloaded, never rendered by the browser.
      const kind = kindFromPath(attachment.filePath)
      const inline = kind === 'pdf'
      const contentType = kind ? ATTACHMENT_TYPES[kind].mimeType : 'application/octet-stream'
      // ASCII fallback + RFC 5987 name: file names may hold any script (Persian, Chinese...) and
      // a raw non-latin header value would make the response throw.
      const asciiName = attachment.fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
      return new NextResponse(fileBuffer, {
        headers: {
          'Content-Type': contentType,
          'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`,
          'X-Content-Type-Options': 'nosniff',
        },
      })
    }

    return NextResponse.json({ success: true, data: attachment })
  } catch (error) {
    console.error('Error fetching attachment:', error)
    return NextResponse.json({ error: 'Failed to fetch attachment' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; attachmentId: string }> },
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { id: noteId, attachmentId } = await params

    const attachment = await prisma.noteAttachment.findFirst({
      where: { id: attachmentId, noteId, note: { userId: session.user.id } },
    })

    if (!attachment) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    try {
      if (fs.existsSync(attachment.filePath)) {
        fs.unlinkSync(attachment.filePath)
      }
    } catch {
      // the database row is removed even when the file cannot be
    }

    await prisma.noteAttachment.delete({ where: { id: attachmentId } })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting attachment:', error)
    return NextResponse.json({ error: 'Failed to delete attachment' }, { status: 500 })
  }
}

/**
 * POST → (re)index an attachment that was uploaded before the user accepted AI processing, or whose
 * indexing failed. Same consent rule as the upload: refused without it.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; attachmentId: string }> },
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { id: noteId, attachmentId } = await params
  const attachment = await prisma.noteAttachment.findFirst({
    where: { id: attachmentId, noteId, note: { userId: session.user.id, trashedAt: null } },
    select: { id: true, status: true },
  })
  if (!attachment) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (!(await hasPersistedAiConsent(session.user.id))) {
    return NextResponse.json({ error: 'AI consent required' }, { status: 403 })
  }
  if (attachment.status === 'processing' || attachment.status === 'ready') {
    return NextResponse.json({ success: true, status: attachment.status })
  }
  // A failed run may have left partial passages.
  await prisma.documentChunk.deleteMany({ where: { attachmentId: attachment.id } })
  await prisma.noteAttachment.update({
    where: { id: attachment.id },
    data: { status: 'pending', error: null },
  })
  setImmediate(() => {
    documentIngestionService.ingest(attachment.id).catch((err) => {
      console.error('Document ingestion failed:', err)
    })
  })
  return NextResponse.json({ success: true, status: 'pending' })
}
