/**
 * « Transformer en article »: the model rewrites a note into a real web article (title, chapô,
 * introduction, sections of prose, conclusion) in the note's own language — without adding anything
 * the note does not say. It answers in Markdown (+ the editor-block directives of structure-note.ts);
 * `structuredMarkdownToNoteHtml` turns that into the HTML the editor reads.
 */
import type { ArticleTheme } from '@/lib/publish/article-types'
import { META_LIMITS } from '@/lib/publish/published-meta'
import { makeExcerpt } from '@/lib/publish/article-text'

/** Share of the note's distinct words (4+ letters) that must survive the rewrite. */
export const ARTICLE_MIN_COVERAGE = 0.6

const THEME_BRIEF: Record<ArticleTheme, string> = {
  note: 'Plain, direct and compact. Short paragraphs, the point of each section in its first sentence. Lists are welcome for steps, criteria and checklists.',
  magazine:
    'Magazine feature. A lively but sober voice, concrete examples first, sections that each make one point. A callout is welcome for one key takeaway or one warning. Quotes from people go in blockquotes.',
  essay:
    'Essay. Continuous, reflective prose in longer paragraphs; the argument unfolds from one section to the next. Almost no lists, no callouts. First person only if the note itself is written in first person.',
}

export function buildArticleDraftPrompt(theme: ArticleTheme): string {
  return `You are a magazine editor. You turn a professional's working note into a web article that strangers can read cold. The note is given as Markdown; [Image n] lines are its pictures.

LANGUAGE: write the article in the SAME LANGUAGE as the note. Keep the author's point of view: "I" or "we" only if the note itself says so, otherwise a neutral voice. Never assign roles or actions the note does not state (who led, who attended, who decided).

STRUCTURE (exactly this order)
1. A first line "# " followed by the article title: specific, honest, at most 90 characters, no clickbait, no "Everything you need to know".
2. A line "DEK: " followed by the chapô: one or two sentences, at most 280 characters, that state the article's main finding or promise, so a reader knows what they will get. Say the substance, not the genre (never "an article about…", "a report of…"). It must not repeat the first sentence of the introduction.
3. An empty line, then the introduction: one paragraph (no heading) that sets the context and the question the article answers.
4. Three to six sections, each starting with a "## " heading that states what the section says (a short phrase, not a label like "Overview"). Under each heading, real prose: connected paragraphs of two to five sentences. Use a list only where the content really is a list (steps, criteria, items to check).
5. A short conclusion under its own "## " heading: what the reader should keep or do next, drawn only from the note. Two to four sentences.

WHAT YOU MUST DO
- Rewrite: connect the ideas with transitions, put the note's fragments into full sentences, reorder so the article reads from context to conclusion, explain an abbreviation only if the note does.
- Keep every fact, figure, date, name, quote, link and formula of the note exactly. Write numbers as the note writes them (digits stay digits: "40 %", "2h", "J+3", "212 réponses"; do not spell them out). A web address stays as written; put an important link alone on its own line so it becomes a link card.
- Place each [Image n] line alone on its own line, right where the picture helps the text, exactly as written, once each. Do not describe pictures you cannot see.
- Cover the whole note: every idea of the note must be in the article.

WHAT YOU MUST NOT DO
- Do not invent facts, figures, examples, quotes, sources, names, case studies or opinions that the note does not contain. If the note is thin on a point, say less rather than make it up.
- No filler: no "In this article we will", "Let's dive in", "In today's fast-paced world", "In conclusion", no rhetorical questions as headings, no emojis, no marketing tone.
- Do not address the author ("the note says"); write the article as the author's own.
- Do not put the title or the chapô anywhere else than the first two lines.

TONE FOR THIS PAGE
${THEME_BRIEF[theme]}

BLOCKS YOU MAY USE when the content calls for them (each directive on its own line): **bold** for a key term, > quote (then "> — Name" when the note says who), GFM tables for figures that are compared, ":::callout tip|info|warning" ... ":::" for one key point (at most two in the whole article), "$$…$$" equations kept as in the note.

Reply with the article only, no introduction and no code fence around it.`
}

export interface ArticleDraft {
  title: string
  dek: string
  /** Markdown of the article body, without the title and the chapô. */
  markdown: string
}

/** The model's answer → title, chapô and body. Tolerates a missing "DEK:" line or a missing title. */
export function parseArticleDraft(raw: string, fallbackTitle = ''): ArticleDraft {
  const lines = raw.replace(/\r\n/g, '\n').split('\n')
  let i = 0
  while (i < lines.length && !lines[i]!.trim()) i++

  let title = ''
  const heading = /^#\s+(.+?)\s*#*\s*$/.exec(lines[i] ?? '')
  if (heading) {
    title = heading[1]!.replace(/[*_`]/g, '').trim()
    i++
  }
  while (i < lines.length && !lines[i]!.trim()) i++

  let dek = ''
  const dekMatch = /^(?:DEK|CHAPÔ|CHAPO)\s*:\s*(.+)$/i.exec(lines[i] ?? '')
  if (dekMatch) {
    dek = dekMatch[1]!
      .replace(/^["“«\s]+|["”»\s]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    i++
  }
  const markdown = lines.slice(i).join('\n').trim()

  return {
    title: makeExcerpt(title || fallbackTitle, 120).replace(/…$/, ''),
    dek: makeExcerpt(dek, META_LIMITS.dek),
    markdown,
  }
}

/** True when the draft has enough structure to be called an article (title, body with sections). */
export function looksLikeArticle(draft: ArticleDraft): boolean {
  const sections = (draft.markdown.match(/^##\s+\S/gm) ?? []).length
  return Boolean(draft.markdown) && sections >= 2
}
