import { makeExcerpt } from '@/lib/publish/article-text'
import { META_LIMITS } from '@/lib/publish/published-meta'

const SEO_TITLE_MAX = 60
const SEO_DESCRIPTION_MAX = 155

interface PublishSuggestion {
  dek: string
  seoTitle: string
  seoDescription: string
}

export const PUBLISH_SUGGEST_SYSTEM = `You write the editorial metadata of a note that its author is about to publish as a web page. The note is given as Markdown.

Write in the SAME LANGUAGE as the note.

Return one JSON object and nothing else, with exactly these keys:
- "dek": the lead-in under the page title. One or two sentences, at most 280 characters, that state the substance of the page (its main finding, claim or promise) so a reader knows what they will get. Never describe the document itself: no "report of", "summary of", "this note", "this article", "compte rendu", "résumé" or their equivalents in the note's language. Not a copy of the first sentence.
- "seoTitle": the title shown by search engines, at most 58 characters. Concrete and specific; it may differ from the note's own title.
- "seoDescription": the snippet shown by search engines, between 140 and 155 characters. One or two plain sentences that say what the page contains.

Rules: plain, factual, no hype or filler words ("discover", "ultimate", "everything you need to know", "in this article"), no emojis, no quotation marks around the text, no hashtags, no clickbait. Use only what the note says: do not add facts, figures or claims, and keep numbers as digits as the note writes them. Do not mention that you are an AI.`

function stripJsonFence(raw: string): string {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const body = fenced ? fenced[1]! : raw
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  return start >= 0 && end > start ? body.slice(start, end + 1) : body
}

function oneLine(value: unknown): string {
  return typeof value === 'string'
    ? value
        .replace(/\s+/g, ' ')
        .replace(/^["“«\s]+|["”»\s]+$/g, '')
        .trim()
    : ''
}

/** Cuts at a sentence end when one falls late enough, else at a word (no ellipsis for the dek). */
function cutSentence(text: string, max: number): string {
  const chars = Array.from(text)
  if (chars.length <= max) return text
  const cut = chars.slice(0, max).join('')
  const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
  if (lastStop > max * 0.5) return cut.slice(0, lastStop + 1).trim()
  return makeExcerpt(text, max)
}

/** The model's answer → bounded suggestion, or null when it is not usable. */
export function parsePublishSuggestion(raw: string): PublishSuggestion | null {
  let data: Record<string, unknown>
  try {
    data = JSON.parse(stripJsonFence(raw))
  } catch {
    return null
  }
  const dek = oneLine(data.dek)
  const seoTitle = oneLine(data.seoTitle)
  const seoDescription = oneLine(data.seoDescription)
  if (!dek && !seoTitle && !seoDescription) return null
  return {
    dek: cutSentence(dek, META_LIMITS.dek),
    seoTitle: makeExcerpt(seoTitle, SEO_TITLE_MAX),
    seoDescription: cutSentence(seoDescription, SEO_DESCRIPTION_MAX),
  }
}
