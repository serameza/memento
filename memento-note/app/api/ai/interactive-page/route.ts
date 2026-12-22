import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/auth'
import { getSystemConfig } from '@/lib/config'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { getSlidesProvider } from '@/lib/ai/factory'
import {
  generatePagePlan,
  generatePageSection,
  PLAN_KINDS,
} from '@/lib/ai/services/interactive-page-llm.service'
import { markAiUsage } from '@/lib/ai/usage/context'
import { getServerTranslator } from '@/lib/i18n/server-translator'

export const maxDuration = 60

const sectionPlanSchema = z.object({
  title: z.string().min(1),
  goal: z.string().min(1),
  covers: z.array(z.string()).nullish(),
  demoKind: z.enum(PLAN_KINDS),
  demoGoal: z.string().nullish(),
})

const requestSchema = z.object({
  action: z.enum(['plan', 'section']),
  content: z.string().min(40).max(500_000),
  lang: z.string().optional(),
  noteId: z.string().optional(),
  notebookId: z.string().optional(),
  pageTitle: z.string().optional(),
  sectionId: z.string().optional(),
  section: sectionPlanSchema.optional(),
  /** The whole plan, so a section knows what the others cover. */
  outline: z.array(sectionPlanSchema).max(6).optional(),
  index: z.number().int().min(0).max(5).optional(),
})

export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!(await hasUserAiConsent())) {
      return aiConsentForbiddenResponse()
    }

    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }
    const parsed = requestSchema.parse(body)
    const wordCount = parsed.content
      .replace(/<[^>]+>/g, ' ')
      .split(/\s+/)
      .filter(Boolean).length
    if (wordCount < 40) {
      return NextResponse.json(
        { error: 'Contenu trop court pour une page interactive (~40 mots min.)' },
        { status: 400 },
      )
    }

    const config = await getSystemConfig()
    const provider = getSlidesProvider(config)
    const lang = parsed.lang || 'en'
    markAiUsage({ userId: session.user.id, feature: 'interactive_page' })

    if (parsed.action === 'plan') {
      const result = await generatePagePlan({
        content: parsed.content,
        lang,
        provider,
      })
      if (!result.ok) {
        return NextResponse.json(
          { error: result.error, reason: result.reason, attempts: result.attempts },
          { status: result.error === 'unsuitable_content' ? 422 : 502 },
        )
      }
      return NextResponse.json({ plan: result.plan, attempts: result.attempts })
    }

    if (parsed.action === 'section') {
      if (!parsed.section || !parsed.sectionId || !parsed.pageTitle) {
        return NextResponse.json(
          { error: 'section, sectionId and pageTitle are required' },
          { status: 400 },
        )
      }
      const result = await generatePageSection({
        content: parsed.content,
        lang,
        provider,
        pageTitle: parsed.pageTitle,
        sectionId: parsed.sectionId,
        section: parsed.section,
        outline: parsed.outline,
        index: parsed.index,
      })
      if (!result.ok) {
        return NextResponse.json(
          {
            error: 'section_generation_failed',
            issues: result.issues?.slice(0, 12),
            attempts: result.attempts,
          },
          { status: 422 },
        )
      }
      return NextResponse.json({ section: result.section, attempts: result.attempts })
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          error: 'Invalid request',
          issues: error.issues.slice(0, 10).map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        },
        { status: 400 },
      )
    }
    const message =
      error instanceof Error ? error.message : (await getServerTranslator())('general.error')
    console.error('[/api/ai/interactive-page]', error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
