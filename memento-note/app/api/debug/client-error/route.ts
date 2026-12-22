import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'

/** Enough for a message and a stack; a page cannot fill the server log with more. */
const MAX_REPORT_LENGTH = 4000

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const report = JSON.stringify(await request.json())
    console.error('[client error]', report.slice(0, MAX_REPORT_LENGTH))
  } catch {
    // ignore malformed payload
  }
  return NextResponse.json({ ok: true })
}
