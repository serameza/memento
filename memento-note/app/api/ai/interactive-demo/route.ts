import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/auth'
import { getSystemConfig } from '@/lib/config'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { getSlidesProvider } from '@/lib/ai/factory'
import { generateInteractiveDemoFromContent } from '@/lib/ai/services/interactive-demo-generate.service'
import { markAiUsage } from '@/lib/ai/usage/context'
import { getServerTranslator } from '@/lib/i18n/server-translator'

export const maxDuration = 180

const requestSchema = z.object({
  content: z.string().min(20),
  selection: z.string().optional().nullable(),
  lang: z.string().optional(),
  noteId: z.string().optional(),
})

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

export async function POST(req: NextRequest) {
  const t = await getServerTranslator()
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!(await hasUserAiConsent())) {
      return aiConsentForbiddenResponse()
    }

    const body = await req.json()
    const parsed = requestSchema.parse(body)
    // Keep raw HTML/markdown so formula extractors see $...$ / KaTeX like slides
    const sourceRaw = parsed.selection?.trim() || parsed.content
    const sourcePlain = stripHtml(sourceRaw)
    const wordCount = sourcePlain.split(/\s+/).filter(Boolean).length
    if (wordCount < 20) {
      return NextResponse.json(
        {
          error: t('interactiveDemo.needMoreText'),
        },
        { status: 400 },
      )
    }

    markAiUsage({ userId: session.user.id, feature: 'interactive_demo' })

    const config = await getSystemConfig()
    const lang = parsed.lang || 'en'
    // Same admin model as slide decks (AI_PROVIDER_SLIDES / AI_MODEL_SLIDES → chat fallback)
    const provider = getSlidesProvider(config)

    const result = await generateInteractiveDemoFromContent({
      content: sourceRaw,
      lang,
      provider,
    })

    if (!result.ok) {
      const first = result.issues[0]
      const detail = first ? `${first.path ? first.path + ': ' : ''}${first.message}` : ''
      console.error(
        '[/api/ai/interactive-demo] validation failed after repairs',
        result.issues.slice(0, 10),
      )
      return NextResponse.json(
        {
          error: detail
            ? `${t('interactiveDemo.generateFailed')} — ${detail}`
            : t('interactiveDemo.generateFailed'),
          issues: result.issues.slice(0, 10),
          attempts: result.attempts,
        },
        { status: 422 },
      )
    }

    return NextResponse.json({
      demo: result.demo,
      attempts: result.attempts,
    })
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 })
    }
    const message = error instanceof Error ? error.message : t('interactiveDemo.generateFailed')
    console.error('[/api/ai/interactive-demo]', error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
