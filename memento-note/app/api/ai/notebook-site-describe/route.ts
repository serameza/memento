import { NextRequest, NextResponse } from 'next/server'
import { generateText } from 'ai'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { getChatProvider } from '@/lib/ai/factory'
import { getSystemConfig } from '@/lib/config'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import {
  SITE_DESCRIBE_SYSTEM,
  buildSiteDescribePrompt,
  parseSiteDescription,
} from '@/lib/ai/notebook-site-describe'
import { SITE_MAX_NOTES } from '@/lib/publish/site-types'
import { runWithAiUsage } from '@/lib/ai/usage/context'

class UnusableAnswerError extends Error {}

/**
 * POST { notebookId, noteIds } → { description }: one or two sentences about the notebook, in the language of the
 * selected notes, written from their titles and beginnings.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!(await hasUserAiConsent())) return aiConsentForbiddenResponse()

    const body = await request.json().catch(() => ({}))
    const notebookId = typeof body.notebookId === 'string' ? body.notebookId : ''
    const noteIds: string[] = Array.isArray(body.noteIds)
      ? Array.from(
          new Set((body.noteIds as unknown[]).filter((id): id is string => typeof id === 'string')),
        ).slice(0, SITE_MAX_NOTES)
      : []
    if (!notebookId || noteIds.length === 0)
      return NextResponse.json({ error: 'notebookId and noteIds required' }, { status: 400 })

    const notebook = await prisma.notebook.findFirst({
      where: { id: notebookId, userId: session.user.id, trashedAt: null },
      select: { name: true },
    })
    if (!notebook) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    // only this user's notes of this notebook, kept in the order the author chose
    const found = await prisma.note.findMany({
      where: {
        id: { in: noteIds },
        notebookId,
        userId: session.user.id,
        trashedAt: null,
        isArchived: false,
      },
      select: { id: true, title: true, content: true },
    })
    const byId = new Map(found.map((n) => [n.id, n]))
    const notes = noteIds
      .map((id) => byId.get(id))
      .filter((n): n is NonNullable<typeof n> => Boolean(n))
    if (notes.length === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const config = await getSystemConfig()
    const provider = getChatProvider(config)
    const prompt = buildSiteDescribePrompt(notebook.name, notes)

    const description = await runWithAiUsage(
      { userId: session.user.id, feature: 'publish_enhance' },
      async () => {
        const { text } = await generateText({
          model: provider.getModel(),
          system: SITE_DESCRIBE_SYSTEM,
          prompt,
          temperature: 0.3,
        })
        const parsed = parseSiteDescription(text)
        if (!parsed) throw new UnusableAnswerError()
        return parsed
      },
    )

    return NextResponse.json({ description })
  } catch (error: unknown) {
    if (error instanceof UnusableAnswerError) {
      return NextResponse.json({ errorKey: 'ai.genericError' }, { status: 502 })
    }
    const message = error instanceof Error ? error.message : 'Failed to describe the notebook'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
