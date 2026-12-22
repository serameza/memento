import { z } from 'zod'
import { getSystemConfig } from '@/lib/config'
import { getChatProvider } from '@/lib/ai/factory'
import { generateJson } from '@/lib/ai/json-output'
import { noteToSource } from '@/lib/ai/note-source'
import { languageName } from '@/lib/ai/language-names'

export type FlashcardStyle = 'qa' | 'cloze' | 'concept'

interface GeneratedFlashcard {
  front: string
  back: string
  type: FlashcardStyle
}

const STYLE_HINTS: Record<FlashcardStyle, string> = {
  qa: 'question/answer pairs — front is a clear question, back is a concise answer',
  cloze:
    'fill-in-the-blank — front uses ___ for the missing word(s), back is the complete sentence',
  concept: 'term/definition — front is a term or concept name, back is its definition',
}

const cardsSchema = z.object({
  cards: z
    .array(
      z.object({ front: z.string().min(1), back: z.string().min(1), type: z.string().optional() }),
    )
    .min(1),
})

const SYSTEM = `You write flashcards for spaced repetition from a student's notes.

Rules:
- One card = one fact, definition, cause, step or formula. Atomic, never two questions in one.
- Cover the whole note, in proportion to its parts; favour what is worth remembering over trivia.
- The front must be answerable without seeing the note: give enough context ("In photosynthesis, …"), avoid "according to the text".
- The back is short (a word, a value, one or two sentences).
- Only facts from the notes; keep names, numbers and formulas exactly as written.
- No two cards test the same thing.
- Write in the requested language.

Reply with JSON only: {"cards":[{"front":"…","back":"…","type":"qa"}]}`

export async function generateFlashcardsFromNote(params: {
  title: string
  /** Note content (HTML or Markdown) */
  content: string
  count: number
  style: FlashcardStyle
  language?: string
}): Promise<GeneratedFlashcard[]> {
  const count = Math.min(20, Math.max(5, params.count))
  const source = noteToSource(params.content, { maxChars: 12_000 })
  const language = languageName(params.language) ?? 'the language the notes are written in'
  const config = await getSystemConfig()
  const { cards } = await generateJson({
    model: getChatProvider(config).getModel(),
    system: SYSTEM,
    prompt: `Write exactly ${count} cards. Style: ${params.style} — ${STYLE_HINTS[params.style]}. Language: ${language}.

NOTES: ${params.title || 'Untitled'}
<<<
${source.text}
>>>`,
    schema: cardsSchema,
    temperature: 0.4,
  })
  const seen = new Set<string>()
  return cards
    .map((c) => ({
      front: c.front.trim().slice(0, 500),
      back: c.back.trim().slice(0, 800),
      type: (['qa', 'cloze', 'concept'].includes(c.type ?? '')
        ? c.type
        : params.style) as FlashcardStyle,
    }))
    .filter((c) => {
      const key = c.front.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return params.style !== 'cloze' || c.front.includes('___')
    })
    .slice(0, count)
}
