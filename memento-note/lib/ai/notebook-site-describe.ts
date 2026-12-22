import { htmlToPlainText, makeExcerpt } from '@/lib/publish/article-text'
import { resolveArticleLanguage } from '@/lib/publish/article-language'
import { SITE_DESCRIPTION_MAX } from '@/lib/publish/site-types'

const SITE_DESCRIBE_MAX_NOTES = 30
const BEGINNING_CHARS = 320

export const SITE_DESCRIBE_SYSTEM = `You write the description of a notebook that its author is about to publish as a small website. You are given the notebook's name and, for some of its notes, the title and the beginning.

Write in the SAME LANGUAGE as the notes.

Answer with one or two plain sentences, at most 280 characters in total, that tell a visitor what this notebook is about and what they will find in it. State the substance (the subject, the angle, who it is for if the notes say so). Never describe the website itself: no "this notebook", "this site", "welcome", "ce carnet rassemble", "bienvenue" or their equivalents.

Rules: factual and specific, no hype or filler ("discover", "ultimate", "everything you need to know"), no emojis, no quotation marks around the text, no hashtags, no lists, no line breaks. Use only what the notes say: do not add facts, figures or claims. Do not mention that you are an AI. Answer with the description only.`

interface SiteDescribeNote {
  title?: string | null
  content?: string | null
}

/** The language most of the notes are written in, as an English name (« French »): the model is told, not left to guess. */
function dominantLanguageName(notes: SiteDescribeNote[]): string | null {
  const counts = new Map<string, number>()
  for (const n of notes.slice(0, SITE_DESCRIBE_MAX_NOTES)) {
    const { lang } = resolveArticleLanguage(null, htmlToPlainText(n.content || ''), n.title || '')
    counts.set(lang, (counts.get(lang) ?? 0) + 1)
  }
  let best: string | null = null
  let max = 0
  for (const [lang, count] of counts) {
    if (count > max) {
      max = count
      best = lang
    }
  }
  if (!best) return null
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(best) ?? null
  } catch {
    return null
  }
}

/** Prompt: notebook name, then « title — beginning » for the first notes, in reading order. */
export function buildSiteDescribePrompt(name: string, notes: SiteDescribeNote[]): string {
  const lines = notes.slice(0, SITE_DESCRIBE_MAX_NOTES).map((n, i) => {
    const title = (n.title || '').trim()
    const start = makeExcerpt(htmlToPlainText(n.content || ''), BEGINNING_CHARS)
    return `${i + 1}. ${title || '(untitled)'}${start ? ` — ${start}` : ''}`
  })
  const more =
    notes.length > SITE_DESCRIBE_MAX_NOTES
      ? `\n(and ${notes.length - SITE_DESCRIBE_MAX_NOTES} more notes)`
      : ''
  const language = dominantLanguageName(notes)
  const instruction = language ? `Write the description in ${language}.\n\n` : ''
  return `${instruction}Notebook name: ${name.trim() || '(unnamed)'}\n\nNotes:\n${lines.join('\n')}${more}`
}

/** The model's answer → a single bounded paragraph, or '' when it is unusable. */
export function parseSiteDescription(raw: string): string {
  const quotes = /^["“«\s]+|["”»\s]+$/g
  const text = raw
    .replace(/^```[a-z]*\s*|```\s*$/gi, '')
    .replace(/\s+/g, ' ')
    .replace(quotes, '')
    .replace(/^(description|résumé|summary)\s*[:：]\s*/i, '')
    .replace(quotes, '')
    .trim()
  if (!text) return ''
  const chars = Array.from(text)
  if (chars.length <= SITE_DESCRIPTION_MAX) return text
  const cut = chars.slice(0, SITE_DESCRIPTION_MAX).join('')
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
  return stop > SITE_DESCRIPTION_MAX * 0.5
    ? cut.slice(0, stop + 1).trim()
    : makeExcerpt(text, SITE_DESCRIPTION_MAX)
}
