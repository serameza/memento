/**
 * JSON output from any configured model.
 *
 * Several providers in use (DeepSeek, Ollama, some OpenRouter models) do not support
 * `response_format: json_schema`, so `generateObject` fails on them. This helper asks for JSON in
 * the prompt, extracts it from the reply (fences, <think> blocks, surrounding prose), validates it
 * with zod and, when validation fails, retries once with the validation errors so the model can
 * correct itself.
 */
import { generateText, type LanguageModel } from 'ai'
import type { z } from 'zod'
import { cleanAIJsonResponse } from '@/lib/ai/utils/clean-ai-response'

class JsonOutputError extends Error {
  constructor(
    message: string,
    readonly raw: string,
  ) {
    super(message)
    this.name = 'JsonOutputError'
  }
}

/** Find the first JSON object or array in a model reply. */
export function extractJson(text: string): unknown | null {
  if (!text) return null
  const cleaned = cleanAIJsonResponse(text)
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = (fenced?.[1] ?? cleaned).trim()
  try {
    return JSON.parse(candidate)
  } catch {
    // fall through to the widest brace/bracket span
  }
  const start = candidate.search(/[[{]/)
  if (start < 0) return null
  const open = candidate[start]
  const close = open === '{' ? '}' : ']'
  const end = candidate.lastIndexOf(close)
  if (end <= start) return null
  try {
    return JSON.parse(candidate.slice(start, end + 1))
  } catch {
    return null
  }
}

function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 12)
    .map((issue) => `- ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n')
}

export async function generateJson<T>(opts: {
  model: LanguageModel
  system: string
  prompt: string
  schema: z.ZodType<T>
  temperature?: number
  maxOutputTokens?: number
  /** Extra attempts after the first one (default 1) */
  retries?: number
}): Promise<T> {
  const { model, system, schema } = opts
  const retries = opts.retries ?? 1
  let prompt = opts.prompt
  let lastRaw = ''
  for (let attempt = 0; attempt <= retries; attempt++) {
    const { text } = await generateText({
      model,
      system,
      prompt,
      temperature: opts.temperature,
      maxOutputTokens: opts.maxOutputTokens,
    })
    lastRaw = text
    const json = extractJson(text)
    if (json === null) {
      prompt = `${opts.prompt}\n\nYour previous reply was not valid JSON. Reply with ONE JSON value only, no prose, no code fence.`
      continue
    }
    const parsed = schema.safeParse(json)
    if (parsed.success) return parsed.data
    prompt = `${opts.prompt}\n\nYour previous JSON did not match the required format:\n${describeIssues(parsed.error)}\n\nPrevious JSON:\n${JSON.stringify(json).slice(0, 6000)}\n\nReply with the corrected JSON only.`
  }
  throw new JsonOutputError('Model did not return valid JSON', lastRaw)
}
