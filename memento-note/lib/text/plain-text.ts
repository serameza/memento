/** Plain text for embeddings and similarity (clipped HTML, Persian, Arabic, etc.). */

/** Size of one embedding API chunk (~2500 tokens, safe for Persian). */
const EMBEDDING_CHUNK_CHARS = 6000
const EMBEDDING_CHUNK_OVERLAP = 300

const CLIP_FOOTER_PATTERN = /<hr\s*\/?>\s*<p[^>]*>\s*<small>[\s\S]*?<\/small>\s*<\/p>\s*$/i

/** Server threshold: below it no title is generated, even on an explicit click. */
export const MIN_WORDS_FOR_TITLE_SUGGESTION = 10
/** Automatic threshold, matching the settings text ("after 50+ words"). */
export const MIN_WORDS_FOR_AUTO_TITLE = 50

export function countPlainWords(htmlOrText: string): number {
  const plain = stripHtmlToPlainText(htmlOrText)
  if (!plain) return 0
  // Chinese and Japanese write without spaces: two characters make about one word.
  const unspaced =
    plain.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length ?? 0
  return plain.split(/\s+/).length + Math.floor(unspaced / 2)
}

/** Tags inside a sentence: removing them must not add a space ("<b>Paris</b>,"). */
export const INLINE_TAG = /<\/?(?:strong|b|em|i|u|s|mark|code|span|a|sub|sup)(?:\s[^>]*)?>/gi

/** Without the formulas: inside a sentence, their LaTeX code is unreadable. */
export const withoutFormulas = (html: string): string =>
  html.replace(/<div[^>]*data-type="math-equation"[^>]*>[\s\S]*?(?:<\/div>|$)/gi, ' ')

export function stripHtmlToPlainText(html: string): string {
  if (!html) return ''
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(INLINE_TAG, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Plain text that keeps one line per block (paragraph, heading, list item): for excerpts shown to
 * the user, where "Budget" (a heading) must not run into the next sentence. Not for embeddings
 * (their text, and so their hash, stays the one of stripHtmlToPlainText).
 */
export function htmlToBlockText(html: string): string {
  if (!html) return ''
  if (!looksLikeHtml(html)) return html.trim()
  return stripHtmlToPlainText(
    html.replace(/<br\s*\/?>|<\/(?:p|h[1-6]|li|blockquote|pre|div|tr)>/gi, ' \u0001 '),
  )
    .split('\u0001')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
}

/** Removes the source footer of clipped notes (left-to-right noise for embeddings). */
export function stripClipFooterFromHtml(html: string): string {
  if (!html) return ''
  return html.replace(CLIP_FOOTER_PATTERN, '').trim()
}

export function looksLikeHtml(text: string): boolean {
  return /<[a-z][\s\S]*>/i.test(text)
}

/** Title and whole body as plain text, never truncated (long articles become several chunks). */
export function prepareNoteTextForEmbedding(
  title: string | null | undefined,
  content: string,
): string {
  const withoutFooter = stripClipFooterFromHtml(content || '')
  const body = looksLikeHtml(withoutFooter)
    ? stripHtmlToPlainText(withoutFooter)
    : withoutFooter.trim()
  const parts = [title?.trim(), body].filter(Boolean) as string[]
  return parts.join('\n\n')
}

/** Splits a long article into overlapping chunks so that all of it is embedded. */
export function splitPlainTextForEmbeddingChunks(text: string): string[] {
  const normalized = text.trim()
  if (!normalized) return []
  if (normalized.length <= EMBEDDING_CHUNK_CHARS) return [normalized]

  const chunks: string[] = []
  let start = 0
  while (start < normalized.length) {
    const end = Math.min(start + EMBEDDING_CHUNK_CHARS, normalized.length)
    chunks.push(normalized.slice(start, end))
    if (end >= normalized.length) break
    start = Math.max(start + 1, end - EMBEDDING_CHUNK_OVERLAP)
  }
  return chunks
}

/** Mean of several vectors, L2-normalised (usual for long documents). */
export function meanPoolEmbeddingVectors(vectors: number[][]): number[] {
  if (vectors.length === 0) return []
  if (vectors.length === 1) return vectors[0]

  const dim = vectors[0].length
  const sums = new Array(dim).fill(0)
  for (const vec of vectors) {
    for (let i = 0; i < dim; i++) sums[i] += vec[i]
  }
  const mean = sums.map((s) => s / vectors.length)
  let norm = 0
  for (const x of mean) norm += x * x
  norm = Math.sqrt(norm)
  if (norm === 0) return mean
  return mean.map((x) => x / norm)
}

/** Body only, ready for the embedding model. */
export function prepareTextForEmbedding(content: string): string {
  return prepareNoteTextForEmbedding(null, content)
}

/** Short UI preview; does not affect semantic similarity. */
export function excerptPlainNoteContent(
  title: string | null | undefined,
  content: string,
  maxLen = 280,
): string {
  const plain = prepareNoteTextForEmbedding(title, content)
  if (!plain) return ''
  if (plain.length <= maxLen) return plain
  return `${plain.slice(0, maxLen).trim()}…`
}

/** Tokens for Jaccard similarity, in any Unicode script. */
export function tokenizeForSimilarity(text: string, minLength = 2): Set<string> {
  const normalized = text.toLowerCase().normalize('NFKC')
  const words = normalized.match(/[\p{L}\p{N}]{2,}/gu) ?? []
  return new Set(words.filter((w) => w.length >= minLength))
}
