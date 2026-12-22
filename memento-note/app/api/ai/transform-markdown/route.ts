import { NextRequest, NextResponse } from 'next/server'
import { generateText } from 'ai'
import { cleanOutput } from '@/lib/ai/services/paragraph-refactor.service'
import { auth } from '@/auth'
import { getChatProvider } from '@/lib/ai/factory'
import { getSystemConfig } from '@/lib/config'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { runWithAiUsage } from '@/lib/ai/usage/context'

export async function POST(request: NextRequest) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!(await hasUserAiConsent())) {
      return aiConsentForbiddenResponse()
    }

    const { text } = await request.json()

    if (!text || typeof text !== 'string') {
      return NextResponse.json({ error: 'Text is required' }, { status: 400 })
    }

    const wordCount = text.split(/\s+/).length
    if (wordCount < 10) {
      return NextResponse.json(
        { errorKey: 'ai.wordCountMin', params: { min: 10, current: wordCount } },
        { status: 400 },
      )
    }

    if (wordCount > 5000) {
      return NextResponse.json(
        { errorKey: 'ai.wordCountMax', params: { max: 5000, current: wordCount } },
        { status: 400 },
      )
    }

    const config = await getSystemConfig()
    const provider = getChatProvider(config)

    const system = `You format notes in Markdown. Turn the text into clean, well-structured Markdown:
- ## headings for the main sections, ### for sub-sections, when the text has distinct parts;
- bullet or numbered lists for enumerations and steps; tables for tabular data;
- **bold** only for a few key terms; code blocks for code or commands; $…$ for formulas.
Keep every word of content and its language: change the format only, never the meaning, never translate, never add or remove information.
Reply with the Markdown only, no introduction and no code fence around it.`
    const transformedText = await runWithAiUsage(
      { userId: session.user.id, feature: 'reformulate' },
      async () =>
        cleanOutput(
          (
            await generateText({
              model: provider.getModel(),
              system,
              prompt: text,
              temperature: 0.2,
            })
          ).text,
          'markdown',
        ),
    )

    return NextResponse.json({
      originalText: text,
      transformedText,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to transform text to Markdown'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
