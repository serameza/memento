'use server'

import { tool } from 'ai'
import { z } from 'zod'
import { toolRegistry, type ToolContext } from './registry'
import { prisma } from '@/lib/prisma'
import { languageOfUser } from '@/lib/i18n/detect-user-language'
import { normalizeDeck, deckHasSubstance, SLIDE_LAYOUTS } from '@/lib/slides/spec'
import { saveDeck } from '@/lib/slides/generate'
import { resolveSlideTheme, SLIDE_THEME_IDS } from '@/lib/slides/themes'
import { SLIDE_COUNT_MAX } from '@/lib/slides/intent'

const text = z.string().optional()

/** One flat object per slide: function-calling models handle it better than a union. */
const slideSchema = z.object({
  layout: z.enum(SLIDE_LAYOUTS as [string, ...string[]]),
  title: text.describe(
    'Assertion stating the slide idea (max 12 words); optional for statement/quote',
  ),
  subtitle: text,
  points: z
    .array(z.union([z.string(), z.object({ text: z.string(), detail: z.string().optional() })]))
    .optional()
    .describe('points / takeaways: 2–5 short phrases'),
  statement: text.describe('statement: the key message'),
  support: text,
  columns: z
    .array(z.object({ heading: z.string(), text: z.string() }))
    .optional()
    .describe('columns: 2–4 items'),
  left: z.object({ heading: z.string(), points: z.array(z.string()) }).optional(),
  right: z.object({ heading: z.string(), points: z.array(z.string()) }).optional(),
  verdict: text,
  steps: z
    .array(z.object({ label: z.string(), text: z.string() }))
    .optional()
    .describe('steps: ordered steps or dated events'),
  figures: z
    .array(z.object({ value: z.string(), label: z.string() }))
    .optional()
    .describe('figures: 1–4 real numbers'),
  context: text,
  kind: z.enum(['bar', 'line', 'pie']).optional(),
  unit: text,
  data: z
    .array(z.object({ label: z.string(), value: z.number() }))
    .optional()
    .describe('chart: real values only'),
  takeaway: text,
  headers: z.array(z.string()).optional(),
  rows: z.array(z.array(z.string())).optional(),
  formulas: z
    .array(z.object({ latex: z.string(), meaning: z.string().optional() }))
    .optional()
    .describe('formula: KaTeX LaTeX without $'),
  explanation: text,
  quote: text,
  source: text,
  notes: text.describe('Speaker notes: 2–4 sentences the presenter can say'),
})

const buildSlidesTool = (ctx: ToolContext) =>
  tool({
    description: `Create a slide deck. Layouts: title, section, points, statement, columns, compare, steps, figures, chart, table, formula, quote, takeaways. Write every slide completely, with speaker notes.`,
    inputSchema: z.object({
      title: z.string().describe('Deck title'),
      theme: z.enum(SLIDE_THEME_IDS as [string, ...string[]]).optional(),
      slides: z.array(slideSchema).min(2).max(SLIDE_COUNT_MAX),
    }),
    execute: async ({ title, theme, slides }) => {
      try {
        const { deck } = normalizeDeck(
          { title, slides },
          {
            // Agents may cite web sources: their numbers cannot be checked against a note.
            sourceText: JSON.stringify(slides),
            images: [],
            theme: resolveSlideTheme(theme) ?? 'papier',
            lang: await languageOfUser(ctx.userId),
            maxSlides: SLIDE_COUNT_MAX,
          },
        )
        if (!deckHasSubstance(deck))
          return { success: false, error: 'The deck needs at least two content slides.' }
        const canvas = await saveDeck(ctx.userId, deck)
        if (ctx.actionId) {
          await prisma.agentAction
            .update({
              where: { id: ctx.actionId },
              data: {
                status: 'success',
                result: canvas.id,
                log: `${deck.slides.length} slides — ${deck.title}`,
              },
            })
            .catch((err) => console.error('[Slides Tool] Failed to update action status:', err))
        }
        return {
          success: true,
          canvasId: canvas.id,
          canvasName: canvas.name,
          slideCount: deck.slides.length,
          message: `Presentation "${canvas.name}" created with ${deck.slides.length} slides.`,
        }
      } catch (e: any) {
        console.error('[Slides Tool] FATAL:', e)
        return { success: false, error: `Failed: ${e.message}` }
      }
    },
  })

toolRegistry.register({
  name: 'generate_slides',
  description: `Create a presentation (saved in the Lab) from slides you write in full.
Rules: one idea per slide; titles are short assertions, not topic labels; slide text is short phrases, details go in "notes";
numbers, charts and quotes only from your sources; first slide layout "title", last "takeaways"; at most ${SLIDE_COUNT_MAX} slides.
Layouts: ${SLIDE_LAYOUTS.join(', ')}.`,
  isInternal: true,
  buildTool: buildSlidesTool,
})

// Older agents were configured with a separate PowerPoint tool: it now makes the same deck,
// which the Lab exports to .pptx.
toolRegistry.register({
  name: 'generate_pptx',
  description:
    'Create a presentation (exportable to PowerPoint .pptx from the Lab). Same input as generate_slides.',
  isInternal: true,
  buildTool: buildSlidesTool,
})
