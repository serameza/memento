import { z } from 'zod'
import { getChatProvider } from '@/lib/ai/factory'
import { generateJson } from '@/lib/ai/json-output'
import { noteToSource } from '@/lib/ai/note-source'
import { isNumberInSource, sourceNumbers } from '@/lib/slides/spec'
import { getSystemConfig } from '@/lib/config'
import { auth } from '@/auth'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { markAiUsage } from '@/lib/ai/usage/context'

export const maxDuration = 30

const chartSchema = z.object({
  suggestions: z.array(
    z.object({
      type: z
        .enum(['bar', 'horizontal-bar', 'line', 'area', 'pie', 'radar', 'funnel', 'gauge'])
        .catch('bar'),
      title: z.string(),
      data: z.array(
        z.object({
          label: z.union([z.string(), z.number()]),
          value: z.union([z.number(), z.string()]),
        }),
      ),
      description: z.string().optional().nullable(),
    }),
  ),
  detectedData: z.string().optional().nullable(),
})

interface SuggestChartsRequest {
  content: string
  selection?: string | null
  noteId?: string
}

interface ChartSuggestion {
  type: 'bar' | 'horizontal-bar' | 'line' | 'area' | 'pie' | 'radar' | 'funnel' | 'gauge'
  title: string
  data: { label: string; value: number }[]
  description: string
  rationale?: string
}

interface SuggestChartsResponse {
  suggestions: ChartSuggestion[]
  analyzedText: string
  detectedData: string
  hasData: boolean
  error?: string
}

export async function POST(req: Request) {
  // 1. Auth check
  const session = await auth()
  if (!session?.user?.id) {
    console.error('[suggest-charts] NO SESSION')
    return new Response('Unauthorized', { status: 401 })
  }

  if (!(await hasUserAiConsent())) {
    return aiConsentForbiddenResponse()
  }
  const userId = session.user.id

  markAiUsage({ userId, feature: 'suggest_charts' })

  // 2. Parse request body
  let body: SuggestChartsRequest
  try {
    body = await req.json()
  } catch (e) {
    console.error('[suggest-charts] INVALID JSON:', e)
    return Response.json(
      {
        error: 'Invalid request',
        suggestions: [],
        analyzedText: '',
        detectedData: '',
        hasData: false,
      } satisfies SuggestChartsResponse,
      { status: 400 },
    )
  }
  const { content, selection } = body

  if (!content || content.trim().length === 0) {
    console.error('[suggest-charts] EMPTY CONTENT')
    return Response.json(
      {
        error: 'Content is required',
        suggestions: [],
        analyzedText: '',
        detectedData: '',
        hasData: false,
      } satisfies SuggestChartsResponse,
      { status: 400 },
    )
  }

  // Structured text: a table in the note stays a table for the model.
  const rawText = selection && selection.trim() ? selection.trim() : content.trim()
  const textToAnalyze = noteToSource(rawText, { maxChars: 8_000 }).text
  const numbers = sourceNumbers(textToAnalyze)

  try {
    const sysConfig = await getSystemConfig()
    const { suggestions: drafts, detectedData } = await generateJson({
      model: getChatProvider(sysConfig).getModel(),
      system: `You find the data series in a note that are worth charting, and propose charts for them.

A series is 2 or more values of the same quantity (same unit) that can be compared: amounts per category, a value over time, the parts of a whole. Dates, page numbers, list numbering or isolated figures are not series.
- Use only values written in the text, copied exactly; labels come from the text too (never "Item 1").
- Propose 1 to 3 charts, only those that make sense: "line" for change over time, "bar" to compare categories ("horizontal-bar" when labels are long), "pie" only for parts of one whole.
- If the text contains no series, return an empty list.
- title states what the chart shows; description says what to notice (one sentence). Write them in the language of the text.

Reply with JSON only: {"suggestions":[{"type":"bar","title":"…","data":[{"label":"…","value":12}],"description":"…"}],"detectedData":"one short sentence describing the data found, or empty"}`,
      prompt: `TEXT\n<<<\n${textToAnalyze}\n>>>`,
      schema: chartSchema,
      temperature: 0.2,
    })

    // Charts only with numbers that are really in the note.
    const suggestions: ChartSuggestion[] = drafts
      .map((d) => ({
        type: d.type,
        title: d.title.trim(),
        description: (d.description || '').trim(),
        data: d.data
          .map((p) => ({ label: String(p.label).trim(), value: Number(p.value) }))
          .filter((p) => p.label && Number.isFinite(p.value)),
      }))
      .filter((d) => d.data.length >= 2 && d.data.every((p) => isNumberInSource(p.value, numbers)))
      .filter((d) => d.type !== 'pie' || d.data.every((p) => p.value >= 0))
      .slice(0, 3)

    return Response.json({
      suggestions,
      analyzedText: textToAnalyze.substring(0, 100),
      detectedData: suggestions.length ? detectedData || '' : '',
      hasData: suggestions.length > 0,
    } satisfies SuggestChartsResponse)
  } catch (error) {
    console.error('[suggest-charts]', error)
    return Response.json(
      {
        error: 'Chart suggestion failed',
        suggestions: [],
        analyzedText: textToAnalyze.substring(0, 100),
        detectedData: '',
        hasData: false,
      } satisfies SuggestChartsResponse,
      { status: 500 },
    )
  }
}
