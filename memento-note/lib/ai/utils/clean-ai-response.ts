/**
 * Cleaning of model answers.
 * Some models (DeepSeek-R1, MiniMax…) emit <think> blocks that break JSON parsing.
 */

/**
 * Remove <think>...</think> blocks from an answer, including an unclosed one,
 * then any Markdown fences (```json ... ```).
 */
export function cleanAIJsonResponse(text: string): string {
  // 1. Remove closed <think>...</think> blocks
  let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()

  // 2. If an unclosed <think> remains, look for the first '[' or '{'
  if (/<think>/i.test(cleaned)) {
    const jsonStart = cleaned.search(/[\[{]/)
    if (jsonStart !== -1) {
      cleaned = cleaned.slice(jsonStart)
    } else {
      // No JSON after the think block: empty it so that parsing fails cleanly
      cleaned = ''
    }
  }

  // 3. Remove Markdown fences
  cleaned = cleaned
    .replace(/^```(?:json)?\n?/, '')
    .replace(/\n?```$/, '')
    .trim()

  return cleaned
}

/** Remove <think> blocks from a free-text (non-JSON) answer. */
export function cleanAITextResponse(text: string): string {
  let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  if (/<think>/i.test(cleaned)) {
    // Remove everything up to the closing tag, or to the end
    cleaned = cleaned.replace(/<think>[\s\S]*/i, '').trim()
  }
  return cleaned
}
