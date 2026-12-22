import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { mathFromTextService } from '@/lib/ai/services/math-from-text.service'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { markAiUsage } from '@/lib/ai/usage/context'

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!(await hasUserAiConsent())) return aiConsentForbiddenResponse()

    const { description } = await request.json()
    if (!description || typeof description !== 'string' || !description.trim()) {
      return NextResponse.json({ error: 'Description is required' }, { status: 400 })
    }

    markAiUsage({ userId: session.user.id, feature: 'reformulate' })

    const latex = await mathFromTextService.generate(description)

    return NextResponse.json({ latex })
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to generate LaTeX' },
      { status: 500 },
    )
  }
}
