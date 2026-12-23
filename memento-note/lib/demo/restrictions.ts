import { NextResponse } from 'next/server'
import { getServerTranslator } from '@/lib/i18n/server-translator'
import { rateLimit } from '@/lib/rate-limit'
import { DEMO_ACCOUNT_HOURS, DEMO_MAX_FILE_MB, DEMO_MAX_FILES, isDemoMode } from './mode'

/** What a multipart form adds around a file. */
const FORM_OVERHEAD_BYTES = 16 * 1024

/** `error` is a text for the visitor, in their language: `errorKey` tells it apart from a code. */
async function refusal(errorKey: string, status: number, params = {}): Promise<NextResponse> {
  const t = await getServerTranslator()
  const text = t(errorKey, params)
  return NextResponse.json({ error: text, message: text, errorKey, params }, { status })
}

/** Answer of a route that the demo does not offer; null on every other server. */
export async function refuseInDemo(): Promise<NextResponse | null> {
  return isDemoMode() ? refusal('demo.unavailable', 403) : null
}

/**
 * In the demo, refuses a file that is too large or one too many; null means that it is accepted.
 * Called before the body is read: a large one never reaches the memory of the server.
 */
export async function refuseDemoUpload(
  request: Request,
  userId: string,
): Promise<NextResponse | null> {
  if (!isDemoMode()) return null

  const length = Number(request.headers.get('content-length') ?? NaN)
  // Written this way round so that an unknown length is refused too.
  if (!(length <= DEMO_MAX_FILE_MB * 1024 * 1024 + FORM_OVERHEAD_BYTES)) {
    return refusal('demo.fileTooLarge', 413, { size: DEMO_MAX_FILE_MB })
  }

  const { allowed } = await rateLimit(
    userId,
    'demo-upload',
    DEMO_MAX_FILES,
    DEMO_ACCOUNT_HOURS * 3600,
  )
  return allowed ? null : refusal('demo.tooManyFiles', 429, { count: DEMO_MAX_FILES })
}
