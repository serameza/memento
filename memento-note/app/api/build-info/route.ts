import { NextResponse } from 'next/server'
import { version } from '@/package.json'

export const dynamic = 'force-dynamic'

/** Version of this server, and the commit it was built from when the build knows it. */
export async function GET() {
  return NextResponse.json({
    version,
    commit: process.env.GIT_COMMIT ?? 'unknown',
  })
}
