import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { contextualAutoTagService } from '@/lib/ai/services/contextual-auto-tag.service'
import { runLaneForUser } from '@/lib/ai/provider-for-user'
import { getSystemConfig } from '@/lib/config'
import { z } from 'zod'
import { markAiUsage } from '@/lib/ai/usage/context'
import { AiNotConfiguredError } from '@/lib/ai/router'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'

import { getAISettings } from '@/app/actions/ai-settings'
import { noteToSource } from '@/lib/ai/note-source'
import { isDemoMode } from '@/lib/demo/mode'
import { simulateLabels } from '@/lib/demo/simulated-ai'

const requestSchema = z.object({
  content: z.string().min(1, 'Content cannot be empty'),
  notebookId: z.string().optional(),
  language: z.string().default('en'),
})

export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (isDemoMode()) {
      const { content, notebookId } = requestSchema.parse(await req.json())
      return NextResponse.json({ tags: await simulateLabels(content, session.user.id, notebookId) })
    }

    // GDPR AI Consent check
    if (!(await hasUserAiConsent())) {
      return aiConsentForbiddenResponse()
    }

    const userSettings = await getAISettings(session.user.id)
    if (userSettings.autoLabeling === false) {
      return NextResponse.json({ tags: [] })
    }
    markAiUsage({ userId: session.user.id, feature: 'auto_tag' })
    const body = await req.json()
    const parsed = requestSchema.parse(body)
    const { notebookId, language } = parsed
    // Structured text instead of raw HTML: tags and attributes waste the model's attention.
    const content = noteToSource(parsed.content, { maxChars: 2500 }).text
    if (!content.trim()) return NextResponse.json({ tags: [] })

    // If notebookId is provided, use contextual suggestions (IA2)
    if (notebookId) {
      try {
        const suggestions = await contextualAutoTagService.suggestLabels(
          content,
          notebookId,
          session.user.id,
          language,
        )

        const convertedTags = suggestions.map((s) => ({
          tag: s.label,
          confidence: s.confidence,
          ...(s.reasoning && { reasoning: s.reasoning }),
          ...(s.isNewLabel !== undefined && { isNewLabel: s.isNewLabel }),
        }))

        return NextResponse.json({ tags: convertedTags })
      } catch (err) {
        console.error('[/api/ai/tags] contextualAutoTag failed:', err)
        return NextResponse.json({ tags: [] })
      }
    }

    // Otherwise, use legacy auto-tagging (generates new tags)
    try {
      const config = await getSystemConfig()
      const { result: tags } = await runLaneForUser('tags', config, session.user.id, (provider) =>
        provider.generateTags(content, language),
      )
      return NextResponse.json({ tags })
    } catch (err) {
      if (!(err instanceof AiNotConfiguredError)) console.error('[/api/ai/tags]', err)
      return NextResponse.json({ tags: [] })
    }
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 })
    }

    return NextResponse.json({ error: error.message || 'Failed to generate tags' }, { status: 500 })
  }
}
