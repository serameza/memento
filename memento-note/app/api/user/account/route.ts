import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { deleteAccount } from '@/lib/auth/delete-account'

/**
 * DELETE /api/user/account
 * GDPR Right to be Forgotten — hard deletion of the authenticated user and all associated data
 * (`lib/auth/delete-account.ts`).
 *
 * Body: { email: string }  (must match session.user.email for confirmation)
 */
export async function DELETE(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id || !session.user.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Verify email confirmation from request body
    let body: { email?: string } = {}
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }

    if (!body.email || body.email !== session.user.email) {
      return NextResponse.json({ error: 'Email mismatch' }, { status: 400 })
    }

    await deleteAccount(session.user.id)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[DELETE /api/user/account]', error)
    return NextResponse.json({ error: 'Deletion failed' }, { status: 500 })
  }
}
