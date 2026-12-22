import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MockLanguageModelV3 } from 'ai/test'

// No real model, database or canvas: a fake model returns the reply, a fake tool records the diagram.
const state = vi.hoisted(() => ({
  replies: [] as string[],
  prompts: [] as string[],
  built: [] as { title: string; diagram: string }[],
  note: null as { title: string | null; language: string | null } | null,
}))

vi.mock('@/lib/config', () => ({ getSystemConfig: vi.fn(async () => ({})) }))
vi.mock('@/lib/ai/tools', () => ({}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    note: {
      findFirst: vi.fn(async () => state.note),
      findMany: vi.fn(async () => []),
    },
  },
}))
vi.mock('@/lib/ai/tools/registry', () => ({
  toolRegistry: {
    get: () => ({
      buildTool: () => ({
        execute: async (input: { title: string; diagram: string }) => {
          state.built.push(input)
          return { success: true, canvasId: 'canvas-1' }
        },
      }),
    }),
  },
}))
vi.mock('@/lib/ai/factory', () => ({
  getChatProvider: () => ({
    getModel: () =>
      new MockLanguageModelV3({
        doGenerate: async (options) => {
          state.prompts.push(JSON.stringify(options.prompt))
          const text = state.replies.shift() ?? ''
          return {
            content: [{ type: 'text', text }],
            finishReason: { unified: 'stop', raw: 'stop' },
            usage: {
              inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
              outputTokens: { total: 10, text: 10, reasoning: undefined },
            },
            warnings: [],
          }
        },
      }),
  }),
}))

import {
  buildDiagramPrompt,
  DiagramGenerationError,
  generateDiagram,
  graphSchema,
  graphToDiagram,
  passageToDiagramSource,
  resolveDiagramType,
} from '@/lib/ai/services/diagram-generator.service'

const PASSAGE =
  'Le client signe le devis, puis nous lançons l’atelier de cadrage et livrons la feuille de route.'
const GRAPH = {
  title: 'Démarrage de mission',
  type: 'flowchart',
  nodes: [
    { id: 'a', label: 'Devis signé', type: 'ellipse' },
    { id: 'b', label: 'Atelier de cadrage' },
    { id: 'c', label: 'Feuille de route' },
  ],
  edges: [
    { from: 'a', to: 'b', label: 'déclenche' },
    { from: 'b', to: 'c' },
  ],
}

beforeEach(() => {
  state.replies = []
  state.prompts = []
  state.built = []
  state.note = null
})

describe('passageToDiagramSource', () => {
  it('rejects a passage too short to draw', () => {
    expect(() => passageToDiagramSource('Budget et planning')).toThrow(DiagramGenerationError)
    expect(() => passageToDiagramSource('')).toThrow('SOURCE_TOO_SHORT')
  })

  it('keeps a real passage as the source text', () => {
    const source = passageToDiagramSource(PASSAGE)
    expect(source.text).toContain('atelier de cadrage')
    expect(source.wordCount).toBeGreaterThanOrEqual(8)
  })
})

describe('buildDiagramPrompt', () => {
  it('frames a passage and uses the note language', () => {
    const prompt = buildDiagramPrompt({
      type: 'auto',
      noteLang: 'fr',
      title: 'Mission ACME',
      sourceText: PASSAGE,
      kind: 'passage',
    })
    expect(prompt).toContain('Language: French.')
    expect(prompt).toContain('PASSAGE from the note "Mission ACME" (draw only this passage)')
    expect(prompt).toContain(`<<<\n${PASSAGE}\n>>>`)
  })

  it('falls back to the passage’s own language when the note has none', () => {
    const prompt = buildDiagramPrompt({ type: 'flowchart', sourceText: PASSAGE, kind: 'passage' })
    expect(prompt).toContain('Language: the language the passage is written in.')
    expect(prompt.startsWith('A flowchart')).toBe(true)
  })

  it('keeps the notes framing for the panel', () => {
    const prompt = buildDiagramPrompt({
      type: 'mindmap',
      noteLang: 'en',
      title: 'Q3',
      sourceText: 'x',
      kind: 'notes',
    })
    expect(prompt).toContain('NOTES: Q3\n<<<')
    expect(prompt).toContain('Language: English.')
  })
})

describe('resolveDiagramType', () => {
  it('maps legacy names and unknown values', () => {
    expect(resolveDiagramType('mind_map')).toBe('mindmap')
    expect(resolveDiagramType('timeline')).toBe('timeline')
    expect(resolveDiagramType('nonsense')).toBe('auto')
    expect(resolveDiagramType(null)).toBe('auto')
  })
})

describe('graphToDiagram', () => {
  it('drops dangling and self edges and caps labels', () => {
    const graph = graphSchema.parse({
      ...GRAPH,
      nodes: [...GRAPH.nodes, { id: 'd', label: 'x'.repeat(60) }],
      edges: [...GRAPH.edges, { from: 'a', to: 'zz' }, { from: 'b', to: 'b' }],
    })
    const diagram = graphToDiagram(graph, 'auto', 'sketchy')
    expect(diagram.type).toBe('flowchart')
    expect(diagram.style).toBe('sketch-plus')
    expect(diagram.edges).toHaveLength(2)
    expect(diagram.nodes[3]!.label).toHaveLength(40)
  })
})

describe('generateDiagram — passage mode', () => {
  it('draws the passage with the note’s language and builds the canvas', async () => {
    state.note = { title: 'Mission ACME', language: 'fr' }
    state.replies = [JSON.stringify(GRAPH)]
    const result = await generateDiagram({ userId: 'u1', text: PASSAGE, noteIds: ['n1'] })
    expect(result).toEqual({ canvasId: 'canvas-1', title: 'Démarrage de mission' })
    expect(state.prompts[0]).toContain('Language: French.')
    expect(state.prompts[0]).toContain('draw only this passage')
    const diagram = JSON.parse(state.built[0]!.diagram)
    expect(diagram.nodes.map((n: { label: string }) => n.label)).toEqual([
      'Devis signé',
      'Atelier de cadrage',
      'Feuille de route',
    ])
  })

  it('retries once when the reply fails the schema', async () => {
    state.replies = [
      JSON.stringify({ title: 'X', nodes: [{ id: 'a', label: 'Seul' }], edges: [] }),
      JSON.stringify(GRAPH),
    ]
    const result = await generateDiagram({ userId: 'u1', text: PASSAGE })
    expect(result.canvasId).toBe('canvas-1')
    expect(state.prompts).toHaveLength(2)
    expect(state.prompts[1]).toContain('did not match the required format')
  })

  it('fails without building anything when the model never returns a valid graph', async () => {
    state.replies = ['pas de JSON', 'toujours rien']
    await expect(generateDiagram({ userId: 'u1', text: PASSAGE })).rejects.toThrow()
    expect(state.built).toHaveLength(0)
  })

  it('refuses a short passage before calling the model', async () => {
    await expect(generateDiagram({ userId: 'u1', text: 'Trop court' })).rejects.toThrow(
      'SOURCE_TOO_SHORT',
    )
    expect(state.prompts).toHaveLength(0)
  })
})
