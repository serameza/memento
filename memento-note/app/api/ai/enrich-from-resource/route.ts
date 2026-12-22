import { NextRequest, NextResponse } from 'next/server'
import { generateText } from 'ai'
import { auth } from '@/auth'
import { getSystemConfig } from '@/lib/config'
import { getChatProvider } from '@/lib/ai/factory'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { cleanOutput, restoreProtectedHtml } from '@/lib/ai/services/paragraph-refactor.service'
import { runWithAiUsage } from '@/lib/ai/usage/context'

export const maxDuration = 120

const MAX_RESOURCE_CHARS = 40_000
const MAX_NOTE_CHARS = 40_000

/**
 * Enrich a note from a resource (pasted text, web page, chat answer).
 * - complete: the model writes only what the resource adds; the code appends it, so the note
 *   itself is never rewritten.
 * - merge: the model rewrites note + resource into one document; images and formulas the
 *   model drops are put back.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!(await hasUserAiConsent())) {
      return aiConsentForbiddenResponse()
    }

    const { existingContent, resourceText, mode, format } = await request.json()
    if (!resourceText || typeof resourceText !== 'string' || !resourceText.trim()) {
      return NextResponse.json({ error: 'resourceText is required' }, { status: 400 })
    }
    if (!mode || !['complete', 'merge'].includes(mode)) {
      return NextResponse.json({ error: 'mode must be "complete" or "merge"' }, { status: 400 })
    }
    const outFormat: 'html' | 'markdown' = format === 'html' ? 'html' : 'markdown'
    const note = typeof existingContent === 'string' ? existingContent.slice(0, MAX_NOTE_CHARS) : ''
    const resource = resourceText.slice(0, MAX_RESOURCE_CHARS)
    const formatRule =
      outFormat === 'html'
        ? 'Write HTML (<h2>, <h3>, <p>, <ul>/<li>, <strong>, <table>); no Markdown, no code fence.'
        : 'Write Markdown (##, -, **, tables, $…$ for formulas); no code fence.'

    const system =
      mode === 'complete'
        ? `You add to a note what a resource brings that the note does not already contain.
- Write ONLY the new material: never repeat or rewrite what the note already says.
- Organise it under one short heading that names what it adds, with sub-points if needed.
- Keep facts, numbers and names exactly as in the resource; do not invent anything.
- If the resource adds nothing new, reply with exactly: NOTHING_NEW
- Write in the language of the note (or of the resource if the note is empty).
- ${formatRule}
Reply with the new material only, no introduction or comment.`
        : `You merge a note and a resource into one well-structured document.
- Keep every piece of information from both, each stated once; remove repetition.
- Organise by topic with clear headings; keep the note's own structure where it works.
- Keep facts, numbers, names, links, images and formulas exactly; do not invent anything.
- Write in the language of the note (or of the resource if the note is empty).
- ${formatRule}${outFormat === 'html' ? ' Keep every <img> and every element with data-type="inline-math" or data-type="math-equation" unchanged.' : ''}
Reply with the merged document only, no introduction or comment.`

    const prompt = `NOTE\n<<<\n${note || '(empty)'}\n>>>\n\nRESOURCE\n<<<\n${resource}\n>>>`
    const config = await getSystemConfig()
    const raw = await runWithAiUsage(
      { userId: session.user.id, feature: 'reformulate' },
      async () =>
        (
          await generateText({
            model: getChatProvider(config).getModel(),
            system,
            prompt,
            temperature: 0.3,
          })
        ).text,
    )
    let output = cleanOutput(raw, outFormat)

    if (mode === 'complete') {
      if (!output || /^NOTHING_NEW\b/.test(output.replace(/<[^>]+>/g, '').trim())) {
        return NextResponse.json({ enrichedContent: note, addition: '', nothingNew: true })
      }
      const enrichedContent =
        outFormat === 'html' ? `${note}\n<hr>\n${output}` : `${note.trimEnd()}\n\n---\n\n${output}`
      return NextResponse.json({ enrichedContent, addition: output })
    }

    if (outFormat === 'html') output = restoreProtectedHtml(note, output)
    return NextResponse.json({ enrichedContent: output })
  } catch (error: unknown) {
    console.error('[enrich-from-resource] Error:', error)
    return NextResponse.json(
      { error: 'Failed to enrich content', errorKey: 'ai.resource.enrichError' },
      { status: 500 },
    )
  }
}
