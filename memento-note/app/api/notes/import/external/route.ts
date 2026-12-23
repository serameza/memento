import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { auth } from '@/auth'
import { parseImportFiles } from '@/lib/import/parse-import-files'
import { saveImportedNotes } from '@/lib/import/save-imported-notes'
import { refuseDemoUpload } from '@/lib/demo/restrictions'

export const runtime = 'nodejs'
export const maxDuration = 300

const MAX_UPLOAD_BYTES = 200 * 1024 * 1024

/** Import from Evernote (.enex), Notion (export .zip) or Markdown files. */
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }
  const refused = await refuseDemoUpload(req, session.user.id)
  if (refused) return refused

  const formData = await req.formData()
  const uploads = [...formData.values()].filter((f): f is File => f instanceof File)
  if (uploads.length === 0) {
    return NextResponse.json({ success: false, error: 'No file provided' }, { status: 400 })
  }
  if (uploads.reduce((sum, f) => sum + f.size, 0) > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ success: false, error: 'Files too large' }, { status: 413 })
  }

  const files = await Promise.all(
    uploads.map(async (f) => ({ name: f.name, data: Buffer.from(await f.arrayBuffer()) })),
  )
  const parsed = await parseImportFiles(files)
  const summary = await saveImportedNotes(session.user.id, parsed.notes)
  revalidatePath('/home')
  return NextResponse.json({
    success: true,
    ...summary,
    skippedFiles: parsed.skippedFiles,
    truncated: parsed.truncated,
  })
}
