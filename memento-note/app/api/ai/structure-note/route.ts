import { NextRequest, NextResponse } from 'next/server'
import { generateText } from 'ai'
import { auth } from '@/auth'
import { getChatProvider } from '@/lib/ai/factory'
import { getSystemConfig } from '@/lib/config'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { noteToSource } from '@/lib/ai/note-source'
import { cleanOutput } from '@/lib/ai/services/paragraph-refactor.service'
import {
  buildStructurePrompt,
  structuredMarkdownToNoteHtml,
  wordCoverage,
  restoreDroppedLines,
  STRUCTURE_LAYOUTS,
  type StructureLayout,
} from '@/lib/ai/structure-note'
import { runWithAiUsage } from '@/lib/ai/usage/context'

const MIN_WORDS = 20
const MAX_WORDS = 6000
/** A re-layout keeps nearly every word; below this the model rewrote or cut the note. */
const MIN_COVERAGE = 0.85

class ContentLostError extends Error {}

/**
 * POST { content: note HTML, layout?: StructureLayout, toc?: boolean } → { html }
 * Reorganises a rich-text note with the editor's blocks, keeping its words. Recorded as
 * a `reformulate` AI action.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!(await hasUserAiConsent())) return aiConsentForbiddenResponse()

    const body = await request.json().catch(() => ({}))
    const content = typeof body.content === 'string' ? body.content : ''
    const layout: StructureLayout = STRUCTURE_LAYOUTS.includes(body.layout) ? body.layout : 'auto'
    const toc = body.toc === true

    const source = noteToSource(content, { maxChars: 200_000 })
    if (source.wordCount < MIN_WORDS) {
      return NextResponse.json(
        { errorKey: 'ai.wordCountMin', params: { min: MIN_WORDS, current: source.wordCount } },
        { status: 400 },
      )
    }
    if (source.wordCount > MAX_WORDS) {
      return NextResponse.json(
        { errorKey: 'ai.wordCountMax', params: { max: MAX_WORDS, current: source.wordCount } },
        { status: 400 },
      )
    }

    const config = await getSystemConfig()
    const provider = getChatProvider(config)
    const system = buildStructurePrompt({ layout, toc })

    const html = await runWithAiUsage(
      { userId: session.user.id, feature: 'reformulate' },
      async () => {
        let best = { markdown: '', coverage: 0 }
        for (let attempt = 0; attempt < 2; attempt++) {
          const reminder =
            attempt === 0
              ? ''
              : '\n\nIMPORTANT: your previous answer rewrote or dropped parts of the note. Keep EVERY sentence of the note with its original words; only move them into headings, lists and blocks.'
          const { text } = await generateText({
            model: provider.getModel(),
            system: system + reminder,
            prompt: source.text,
            temperature: 0.2,
          })
          const markdown = restoreDroppedLines(source.text, cleanOutput(text, 'markdown'))
          const coverage = wordCoverage(source.text, markdown)
          if (coverage > best.coverage) best = { markdown, coverage }
          if (coverage >= MIN_COVERAGE) break
        }
        if (!best.markdown.trim() || best.coverage < MIN_COVERAGE) throw new ContentLostError()
        return structuredMarkdownToNoteHtml(best.markdown, source.images)
      },
    )

    return NextResponse.json({ html })
  } catch (error: unknown) {
    if (error instanceof ContentLostError) {
      return NextResponse.json({ errorKey: 'ai.structure.contentLost' }, { status: 422 })
    }
    const message = error instanceof Error ? error.message : 'Failed to structure the note'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
