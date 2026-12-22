/**
 * Writing assistant: rewrite a selection or a whole note (clarify, shorten, improve, fix),
 * translate it, explain it, or write new text at the cursor.
 *
 * Rewrites stay in the language of the text: the interface language is only used for
 * explanations and for new text when the note gives no clue. Rich-text notes are sent and
 * returned as HTML so formatting, links, images and formulas survive; anything the model drops
 * that cannot be rewritten (images, formulas) is put back.
 */
import { generateText } from 'ai'
import { getTagsProvider } from '../factory'
import { getSystemConfig } from '@/lib/config'
import { cleanAITextResponse } from '@/lib/ai/utils/clean-ai-response'
import { sanitizeRichHtml } from '@/lib/sanitize-content'
import { languageName } from '@/lib/ai/language-names'

type RefactorMode =
  'clarify' | 'shorten' | 'improveStyle' | 'fix_grammar' | 'translate' | 'explain' | 'write'

interface RefactorResult {
  original: string
  refactored: string
  mode: RefactorMode
  language: string
  wordCountChange: {
    original: number
    refactored: number
    difference: number
    percentage: number
  }
}

/** Minimum words per mode: fixing or explaining one word makes sense, shortening it does not. */
const MIN_WORDS: Record<RefactorMode, number> = {
  clarify: 3,
  shorten: 8,
  improveStyle: 3,
  fix_grammar: 1,
  translate: 1,
  explain: 1,
  write: 0,
}
const MAX_WORDS = 6000

const TASKS: Record<Exclude<RefactorMode, 'write'>, string> = {
  clarify:
    "Rewrite the text so it is clearer: remove ambiguity, put ideas in a logical order, split long sentences, make implicit links explicit. Keep every piece of information and the author's tone. Do not add facts.",
  shorten:
    'Shorten the text by 30 to 50 %. Keep every key fact, number, name and conclusion; remove repetition, filler and hedging. Do not add anything.',
  improveStyle:
    'Improve the writing: precise vocabulary, varied sentence rhythm, smooth transitions, active voice where it reads better. Keep the meaning, the information, the register and roughly the same length.',
  fix_grammar:
    'Correct spelling, grammar, punctuation and agreement errors only. Change nothing else: same words, same style, same structure. If the text has no error, return it unchanged.',
  translate:
    'Translate the text faithfully and naturally. Keep names, numbers, formulas, code and formatting as they are.',
  explain:
    'Explain the text to the reader: what it means, the key terms, and the context needed to understand it. Be concise (at most about 150 words), concrete, and use a short example if it helps.',
}

function formatRule(format: 'html' | 'markdown', mode: RefactorMode): string {
  if (format === 'html') {
    return mode === 'explain'
      ? 'Format: simple HTML (<p>, <strong>, <em>, <ul>/<li>). No Markdown, no code fence.'
      : 'Format: the text is HTML. Return HTML with the same structure (headings, lists, tables, links, bold). Keep every <img>, every element with data-type="inline-math" or data-type="math-equation", and every link exactly as they are. No Markdown, no code fence.'
  }
  return 'Format: Markdown, keeping the structure of the original (headings, lists, tables, links, $…$ formulas). No code fence around the answer.'
}

function systemPrompt(
  mode: RefactorMode,
  format: 'html' | 'markdown',
  language: string | null,
): string {
  const lang =
    mode === 'translate'
      ? `Translate into ${language ?? 'English'}.`
      : mode === 'explain'
        ? `Write the explanation in ${language ?? 'the language of the text'}.`
        : mode === 'write'
          ? `Write in ${language ?? 'the language of the context, or French if there is none'}.`
          : 'Answer in the same language as the text. Never translate it.'
  const task =
    mode === 'write'
      ? "Write new content for a note, following the user's instruction. Be clear, concrete and well structured; use the note context to stay on topic and match its tone. Do not repeat the context."
      : TASKS[mode]
  return `You are the writing assistant of a note-taking app.
${task}
${lang}
${formatRule(format, mode)}
Reply with the resulting text only: no introduction, no comment, no quotation marks around it.`
}

function countWords(text: string): number {
  return text
    .replace(/<[^>]+>/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length
}

/** Remove what models add around the answer: <think>, code fences, "Voici…" lead-ins, quotes. */
export function cleanOutput(raw: string, format: 'html' | 'markdown'): string {
  let text = cleanAITextResponse(raw).trim()
  const fenced = text.match(/^```[a-zA-Z]*\n([\s\S]*?)\n?```$/)
  if (fenced) text = fenced[1]!.trim()
  text = text.replace(/^(?:voici|here is|here's|voilà)[^\n:]{0,80}:\s*\n+/i, '')
  if (/^["«“][\s\S]*["»”]$/.test(text) && !/["«“»”]/.test(text.slice(1, -1)))
    text = text.slice(1, -1).trim()
  return format === 'html' ? sanitizeRichHtml(text) : text
}

/** Put back images and formulas the model dropped from a rich-text rewrite. */
export function restoreProtectedHtml(original: string, rewritten: string): string {
  const protectedRe =
    /<img\b[^>]*>|<(span|div)\b[^>]*data-type="(?:inline-math|math-equation)"[^>]*>[\s\S]*?<\/\1>/gi
  const missing = (original.match(protectedRe) ?? []).filter((tag) => {
    const key = tag.match(/src="([^"]+)"/)?.[1] ?? tag.match(/data-latex="([^"]*)"/)?.[1]
    return key ? !rewritten.includes(key) : false
  })
  if (!missing.length) return rewritten
  return `${rewritten}\n${missing.map((tag) => (tag.startsWith('<img') ? `<p>${tag}</p>` : tag)).join('\n')}`
}

class ParagraphRefactorService {
  validateWordCount(
    content: string,
    mode: RefactorMode = 'clarify',
  ): { valid: boolean; error?: string; errorKey?: string; params?: Record<string, number> } {
    const wordCount = countWords(content || '')
    const min = MIN_WORDS[mode]
    if (wordCount < min) {
      return {
        valid: false,
        errorKey: 'ai.wordCountMin',
        params: { min, current: wordCount },
        error: `min:${min}:current:${wordCount}`,
      }
    }
    if (wordCount > MAX_WORDS) {
      return {
        valid: false,
        errorKey: 'ai.wordCountMax',
        params: { max: MAX_WORDS, current: wordCount },
        error: `max:${MAX_WORDS}:current:${wordCount}`,
      }
    }
    return { valid: true }
  }

  /**
   * @param targetLanguage translate: target language (required); explain/write: language to use
   *   when the text gives no clue. Ignored by the rewrite modes, which keep the text's language.
   * @param writePrompt write: the user's instruction; `content` is then the note context.
   */
  async refactor(
    content: string,
    mode: RefactorMode,
    format: 'html' | 'markdown' = 'markdown',
    targetLanguage?: string,
    writePrompt?: string,
  ): Promise<RefactorResult> {
    const check = this.validateWordCount(content, mode)
    if (!check.valid) throw new Error(check.error)
    if (mode === 'write' && !writePrompt?.trim()) throw new Error('Missing instruction')

    const language =
      mode === 'translate' || mode === 'explain' || mode === 'write'
        ? languageName(targetLanguage)
        : null
    const prompt =
      mode === 'write'
        ? `Instruction: ${writePrompt!.trim()}\n\n${content.trim() ? `Note context:\n<<<\n${content.trim().slice(0, 4000)}\n>>>` : '(no context)'}`
        : `Text:\n<<<\n${content}\n>>>`

    const config = await getSystemConfig()
    const model = getTagsProvider(config).getModel()
    const { text } = await generateText({
      model,
      system: systemPrompt(mode, format, language),
      prompt,
      temperature: mode === 'fix_grammar' || mode === 'translate' ? 0.1 : 0.5,
    })

    let refactored = cleanOutput(text, format)
    if (format === 'html' && mode !== 'explain' && mode !== 'write') {
      refactored = restoreProtectedHtml(content, refactored)
    }
    if (!refactored.trim()) throw new Error('Empty response')

    const original = mode === 'write' ? 0 : countWords(content)
    const after = countWords(refactored)
    return {
      original: content,
      refactored,
      mode,
      language: language ?? 'source',
      wordCountChange: {
        original,
        refactored: after,
        difference: after - original,
        percentage: original ? Math.round(((after - original) / original) * 100) : 0,
      },
    }
  }
}

export const paragraphRefactorService = new ParagraphRefactorService()
