/**
 * Notes → diagram. The only diagram prompt in the app: the AI panel (whole note or notebook) and
 * the editor block menu (one passage, `text`) both go through `generateDiagram`.
 *
 * One structured call returns the graph (nodes, edges, optional zones) drawn from the source;
 * the existing Excalidraw builder (tools/excalidraw.tool.ts) lays it out and saves the canvas.
 * No tool calling, so it works with any configured model.
 */
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSystemConfig } from '@/lib/config'
import { getChatProvider } from '@/lib/ai/factory'
import { generateJson } from '@/lib/ai/json-output'
import { noteToSource, notesToSource, type NoteSource } from '@/lib/ai/note-source'
import { LANGUAGE_NAMES } from '@/lib/ai/language-names'
import { toolRegistry } from '@/lib/ai/tools/registry'
import '@/lib/ai/tools'

export class DiagramGenerationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DiagramGenerationError'
  }
}

export const graphSchema = z.object({
  title: z.string().min(1),
  type: z.string().optional().nullable(),
  nodes: z
    .array(
      z.object({
        id: z.union([z.string(), z.number()]).transform(String),
        label: z.string().min(1),
        type: z.enum(['rect', 'ellipse', 'diamond']).optional().nullable().catch(null),
        zoneId: z.union([z.string(), z.number()]).transform(String).optional().nullable(),
      }),
    )
    .min(2),
  edges: z.array(
    z.object({
      from: z.union([z.string(), z.number()]).transform(String),
      to: z.union([z.string(), z.number()]).transform(String),
      label: z.string().optional().nullable(),
    }),
  ),
  zones: z
    .array(z.object({ id: z.union([z.string(), z.number()]).transform(String), label: z.string() }))
    .optional()
    .nullable(),
})

const TYPE_GUIDE: Record<string, string> = {
  auto: 'Choose the form that fits the content: a flowchart for a process or reasoning, a mind map for a topic and its parts, a timeline for dated events, an org chart for a hierarchy.',
  flowchart: 'A flowchart: steps in order, decisions as diamonds with labelled branches.',
  mindmap:
    'A mind map: the central topic (ellipse) linked to its main ideas, each linked to its details.',
  'org-chart': 'A hierarchy: top element first, each child linked from its parent.',
  'architecture-cloud':
    'An architecture diagram: components grouped in zones (use "zones" and "zoneId"), edges for data or calls between them.',
  'process-map': 'A process map: stages in order, with the main activities of each stage.',
  timeline: 'A timeline: dated events in chronological order, each linked to the next.',
}

const SYSTEM = `You turn notes into a diagram that shows how the ideas relate — what causes, contains, precedes or opposes what.

Rules:
- Use only concepts and relations stated or clearly implied in the notes. Do not add outside knowledge.
- 5 to 14 nodes depending on how much the notes contain; every node connected; the first node is the entry point (type "ellipse").
- Node labels: 1 to 6 words (max 40 characters), the concept itself, not a sentence. type: "ellipse" start/end or central topic, "rect" step or element (default), "diamond" decision.
- Edge labels: a short verb for the relations that need explaining ("produit", "nécessite", "oui"/"non" after a decision). Leave obvious ones unlabelled.
- Write every label in the requested language.

Reply with JSON only:
{"title":"…","type":"flowchart","nodes":[{"id":"a","label":"…","type":"ellipse"}],"edges":[{"from":"a","to":"b","label":"…"}],"zones":[]}`

const STYLE_MAP: Record<string, 'default' | 'sketch-plus' | 'austere'> = {
  sketchy: 'sketch-plus',
  draft: 'sketch-plus',
  handwritten: 'sketch-plus',
  minimal: 'austere',
  professional: 'austere',
  austere: 'austere',
  soft: 'default',
  polished: 'default',
  default: 'default',
  'sketch-plus': 'sketch-plus',
}
const TYPE_MAP: Record<string, string> = {
  mind_map: 'mindmap',
  org_chart: 'org-chart',
  architecture: 'architecture-cloud',
  process_map: 'process-map',
  logic_flow: 'auto',
}

/** Minimum words for a diagram: a whole note or notebook, or one passage from the block menu. */
const DIAGRAM_MIN_WORDS = { notes: 15, passage: 8 } as const
const PASSAGE_MAX_CHARS = 6_000

/** One passage (block text) → prompt source. Throws SOURCE_TOO_SHORT before any model call. */
export function passageToDiagramSource(text: string): NoteSource {
  const source = noteToSource(text || '', { maxChars: PASSAGE_MAX_CHARS })
  if (source.wordCount < DIAGRAM_MIN_WORDS.passage)
    throw new DiagramGenerationError('SOURCE_TOO_SHORT')
  return source
}

export function resolveDiagramType(rawType?: string | null): string {
  const raw = rawType || 'auto'
  return TYPE_MAP[raw] ?? (TYPE_GUIDE[raw] ? raw : 'auto')
}

export function buildDiagramPrompt(params: {
  type: string
  /** Stored note language code (fr, en…); unknown or missing → the model keeps the source's language */
  noteLang?: string | null
  title?: string | null
  sourceText: string
  kind: 'notes' | 'passage'
}): string {
  const language =
    params.noteLang && LANGUAGE_NAMES[params.noteLang]
      ? LANGUAGE_NAMES[params.noteLang]!
      : params.kind === 'passage'
        ? 'the language the passage is written in'
        : 'the language the notes are written in'
  const title = params.title?.trim()
  const header =
    params.kind === 'passage'
      ? `PASSAGE${title ? ` from the note "${title}"` : ''} (draw only this passage)`
      : `NOTES${title ? `: ${title}` : ''}`
  return `${TYPE_GUIDE[params.type] ?? TYPE_GUIDE.auto}\nLanguage: ${language}.\n\n${header}\n<<<\n${params.sourceText}\n>>>`
}

/** Validated graph → the builder's input: labels capped, dangling and self edges dropped. */
export function graphToDiagram(
  graph: z.infer<typeof graphSchema>,
  type: string,
  style?: string | null,
) {
  const ids = new Set(graph.nodes.map((n) => n.id))
  return {
    title: graph.title,
    type: type === 'auto' ? graph.type || 'auto' : type,
    style: STYLE_MAP[style || 'default'] ?? 'default',
    nodes: graph.nodes.map((n) => ({
      id: n.id,
      label: n.label.slice(0, 40),
      type: n.type || undefined,
      zoneId: n.zoneId || undefined,
    })),
    edges: graph.edges
      .filter((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to)
      .map((e) => ({ from: e.from, to: e.to, label: e.label || undefined })),
    zones: graph.zones ?? [],
  }
}

export async function generateDiagram(params: {
  userId: string
  agentId?: string
  actionId?: string
  noteIds?: string[]
  sourceNotebookId?: string | null
  /** Passage mode (block menu): draw this text; `noteIds[0]`, if given, only supplies title and language. */
  text?: string
  diagramType?: string | null
  style?: string | null
  uiLang?: 'fr' | 'en'
}): Promise<{ canvasId: string; title: string }> {
  const select = { id: true, title: true, content: true, language: true } as const
  const passage = typeof params.text === 'string'
  let source: NoteSource
  let title: string | undefined
  let noteLang: string | null | undefined

  if (passage) {
    source = passageToDiagramSource(params.text!)
    const noteId = params.noteIds?.[0]
    const note = noteId
      ? await prisma.note.findFirst({
          where: { id: noteId, userId: params.userId, trashedAt: null },
          select: { title: true, language: true },
        })
      : null
    title = note?.title?.trim()
    noteLang = note?.language
  } else {
    const notes = params.noteIds?.length
      ? await prisma.note.findMany({
          where: { id: { in: params.noteIds }, userId: params.userId, trashedAt: null },
          select,
        })
      : params.sourceNotebookId
        ? await prisma.note.findMany({
            where: {
              notebookId: params.sourceNotebookId,
              userId: params.userId,
              isArchived: false,
              trashedAt: null,
            },
            orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
            take: 15,
            select,
          })
        : []
    if (!notes.length) throw new DiagramGenerationError('NO_SOURCE')

    source =
      notes.length === 1
        ? noteToSource(notes[0]!.content || '', { maxChars: 10_000 })
        : notesToSource(notes, { maxChars: 14_000 })
    if (source.wordCount < DIAGRAM_MIN_WORDS.notes)
      throw new DiagramGenerationError('SOURCE_TOO_SHORT')
    title = notes.length === 1 ? notes[0]!.title?.trim() : ''
    noteLang = notes.find((n) => n.language && LANGUAGE_NAMES[n.language])?.language
  }
  const type = resolveDiagramType(params.diagramType)

  const config = await getSystemConfig()
  const graph = await generateJson({
    model: getChatProvider(config).getModel(),
    system: SYSTEM,
    prompt: buildDiagramPrompt({
      type,
      noteLang,
      title,
      sourceText: source.text,
      kind: passage ? 'passage' : 'notes',
    }),
    schema: graphSchema,
    temperature: 0.3,
  })

  const diagram = graphToDiagram(graph, type, params.style)

  const registered = toolRegistry.get('generate_excalidraw')
  if (!registered) throw new Error('generate_excalidraw tool missing')
  const tool = registered.buildTool({
    userId: params.userId,
    agentId: params.agentId,
    actionId: params.actionId,
    config,
  }) as {
    execute: (input: {
      title: string
      diagram: string
    }) => Promise<{ success: boolean; canvasId?: string; error?: string }>
  }
  const result = await tool.execute({ title: diagram.title, diagram: JSON.stringify(diagram) })
  if (!result?.success || !result.canvasId) throw new Error(result?.error || 'Diagram build failed')
  return { canvasId: result.canvasId, title: diagram.title }
}
