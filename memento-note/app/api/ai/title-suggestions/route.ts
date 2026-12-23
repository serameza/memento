import { NextRequest, NextResponse } from 'next/server'
import { runLaneForUser } from '@/lib/ai/provider-for-user'
import { getSystemConfig } from '@/lib/config'
import { auth } from '@/auth'
import { getAISettings } from '@/app/actions/ai-settings'
import { z } from 'zod'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import {
  countPlainWords,
  MIN_WORDS_FOR_TITLE_SUGGESTION,
  stripHtmlToPlainText,
} from '@/lib/text/plain-text'
import { noteToSource } from '@/lib/ai/note-source'
import { markAiUsage } from '@/lib/ai/usage/context'
import { AiNotConfiguredError } from '@/lib/ai/router'
import { isDemoMode } from '@/lib/demo/mode'
import { simulateTitles } from '@/lib/demo/simulated-ai'

const requestSchema = z.object({
  content: z.string().min(1, 'Content cannot be empty'),
  /** True when the editor asks by itself, without a click. */
  auto: z.boolean().optional(),
})

export async function POST(req: NextRequest) {
  try {
    // Check authentication and user setting
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (isDemoMode()) {
      const { content } = requestSchema.parse(await req.json())
      return NextResponse.json({ suggestions: await simulateTitles(content, session.user.id) })
    }

    // GDPR AI Consent check
    if (!(await hasUserAiConsent())) {
      return aiConsentForbiddenResponse()
    }

    const settings = await getAISettings(session.user.id)
    if (settings.titleSuggestions === false) {
      return NextResponse.json({ suggestions: [] })
    }

    const body = await req.json()
    const { content: rawContent } = requestSchema.parse(body)

    const content = stripHtmlToPlainText(rawContent)

    if (countPlainWords(content) < MIN_WORDS_FOR_TITLE_SUGGESTION) {
      return NextResponse.json({ suggestions: [] })
    }

    const config = await getSystemConfig()
    markAiUsage({ userId: session.user.id, feature: 'auto_title' })

    const source = noteToSource(rawContent, { maxChars: 3500 }).text
    const titlePrompt = `Suggest 3 titles for the note below.

Rules:
- Write the titles in the same language as the note.
- 2 to 8 words each, specific to what this note actually says (its main subject, not a generic category).
- No quotation marks, no final period, no emoji, no "Notes on…" / "Notes sur…" prefix.
- The 3 titles must differ in angle (e.g. topic, key idea, purpose), not just in wording.
- Use only the note: no outside knowledge.

NOTE
<<<
${source}
>>>

Reply ONLY with a JSON array: [{"title": "…", "confidence": 0.9}, {"title": "…", "confidence": 0.8}, {"title": "…", "confidence": 0.7}]`

    const { result: titles } = await runLaneForUser('tags', config, session.user.id, (provider) =>
      provider.generateTitles(titlePrompt),
    )

    // Build the suggestions
    const suggestions = titles
      .map((t: any) => ({
        title: String(t.title || '')
          .replace(/^["«“'\s]+|["»”'.\s]+$/g, '')
          .trim(),
        confidence: Math.round((Number(t.confidence) || 0.5) * 100),
      }))
      .filter((t: { title: string }) => t.title.length > 0 && t.title.length <= 120)
      .slice(0, 3)

    return NextResponse.json({ suggestions })
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 })
    }

    // Without a provider there is nothing to suggest: not a failure of the page that asks by itself.
    if (error instanceof AiNotConfiguredError) return NextResponse.json({ suggestions: [] })

    console.error('[/api/ai/title-suggestions]', error)
    return NextResponse.json({ error: 'Failed to generate titles' }, { status: 500 })
  }
}
