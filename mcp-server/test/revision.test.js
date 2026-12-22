import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { McpError, ErrorCode } from '@modelcontextprotocol/sdk/types.js'
import { CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { registerTools, parseNote, parseNoteLightweight, toRevision } from '../tools.js'
import { requestContext } from '../request-context.js'
import { validateAndSanitize } from '../validation.js'

const UID = 'user-1'
const T0 = new Date('2026-11-11T10:00:00.000Z')
const T1 = new Date('2026-11-11T10:05:00.000Z')

function makeNote(over = {}) {
  return {
    id: 'n1',
    userId: UID,
    title: 'Title',
    content: 'Original',
    color: 'default',
    isPinned: false,
    isArchived: false,
    type: 'richtext',
    checkItems: null,
    labels: null,
    images: null,
    links: null,
    isMarkdown: false,
    size: 'small',
    notebookId: null,
    historyEnabled: true,
    createdAt: T0,
    updatedAt: T0,
    contentUpdatedAt: T0,
    trashedAt: null,
    ...over,
  }
}

// Tiny in-memory Prisma double: one note + its history.
function makePrisma(initial = makeNote()) {
  const state = { note: { ...initial }, history: [] }
  const matchesWhere = (where) =>
    (!('id' in where) || where.id === state.note.id) &&
    (!('userId' in where) || where.userId === state.note.userId) &&
    (!('trashedAt' in where) || where.trashedAt === state.note.trashedAt) &&
    (!('contentUpdatedAt' in where) ||
      where.contentUpdatedAt.getTime() === state.note.contentUpdatedAt.getTime())
  const prisma = {
    note: {
      findFirst: vi.fn(async ({ where }) => (matchesWhere(where) ? { ...state.note } : null)),
      findUnique: vi.fn(async ({ where }) => (matchesWhere(where) ? { ...state.note } : null)),
      updateMany: vi.fn(async ({ where, data }) => {
        if (!matchesWhere(where)) return { count: 0 }
        Object.assign(state.note, data)
        return { count: 1 }
      }),
      update: vi.fn(async ({ where, data }) => {
        if (!matchesWhere(where)) throw new Error('P2025')
        Object.assign(state.note, data)
        return { ...state.note }
      }),
      findMany: vi.fn(async () => [{ ...state.note }]),
    },
    noteHistory: {
      findFirst: vi.fn(async () =>
        state.history.length ? { version: state.history.at(-1).version } : null,
      ),
      create: vi.fn(async ({ data }) => {
        state.history.push(data)
        return data
      }),
    },
    $transaction: vi.fn(async (fn) => fn(prisma)),
    $queryRawUnsafe: vi.fn(),
  }
  return { prisma, state }
}

async function callTool(prisma, name, args) {
  let handler
  const server = {
    setRequestHandler: (schema, fn) => {
      if (schema === CallToolRequestSchema) handler = fn
    },
  }
  registerTools(server, prisma)
  const res = await requestContext.run({ userId: UID }, () =>
    handler({ params: { name, arguments: args } }),
  )
  // Tool failures are results with isError (MCP spec): surface them as exceptions for the tests.
  if (res.isError) throw Object.assign(new Error(res.content[0].text), { isError: true })
  return JSON.parse(res.content[0].text)
}

async function expectConflict(promise) {
  const err = await promise.then(
    () => null,
    (e) => e,
  )
  expect(err.isError).toBe(true)
  expect(err.message).toMatch(
    /^Conflict: the note changed since you read it \(current revision .+\)\. Read it again with get_note/,
  )
  return err
}

describe('revision in outputs', () => {
  it('toRevision gives the ISO string of contentUpdatedAt', () => {
    expect(toRevision(T0)).toBe('2026-11-11T10:00:00.000Z')
    expect(toRevision(null)).toBeNull()
    expect(toRevision('garbage')).toBeNull()
  })

  it('parseNote and parseNoteLightweight expose revision', () => {
    expect(parseNote(makeNote()).revision).toBe(T0.toISOString())
    expect(parseNoteLightweight(makeNote()).revision).toBe(T0.toISOString())
  })

  it('get_note, get_notes (both formats) return revision', async () => {
    const { prisma } = makePrisma()
    expect((await callTool(prisma, 'get_note', { id: 'n1' })).revision).toBe(T0.toISOString())
    expect((await callTool(prisma, 'get_notes', {}))[0].revision).toBe(T0.toISOString())
    expect((await callTool(prisma, 'get_notes', { fullDetails: true }))[0].revision).toBe(
      T0.toISOString(),
    )
  })

  it('search_notes returns revision and selects contentUpdatedAt', async () => {
    const { prisma } = makePrisma()
    prisma.$queryRawUnsafe.mockResolvedValue([makeNote()])
    const res = await callTool(prisma, 'search_notes', { query: 'x' })
    expect(res[0].revision).toBe(T0.toISOString())
    expect(prisma.$queryRawUnsafe.mock.calls[0][0]).toContain('"contentUpdatedAt"')
  })

  it('find_similar_notes returns revision and selects contentUpdatedAt', async () => {
    const { prisma } = makePrisma()
    prisma.note.findUnique.mockResolvedValue({ id: 'n2', title: 'S' })
    prisma.$queryRawUnsafe
      .mockResolvedValueOnce([{ ok: 1 }]) // the source note has an embedding
      .mockResolvedValueOnce([{ ...makeNote({ id: 'n3' }), similarity: 0.9 }])
    const res = await callTool(prisma, 'find_similar_notes', { id: 'n2' })
    expect(res.results[0].revision).toBe(T0.toISOString())
    // The vector is compared in SQL, never selected through Prisma (Unsupported column).
    expect(prisma.$queryRawUnsafe.mock.calls[1][0]).toContain('"contentUpdatedAt"')
    expect(prisma.$queryRawUnsafe.mock.calls[1][0]).toContain('<=> src."embedding"')
  })

  it('create_note returns revision', async () => {
    const { prisma } = makePrisma()
    prisma.note.create = vi.fn(async ({ data }) => ({ ...makeNote(), ...data }))
    const res = await callTool(prisma, 'create_note', { content: 'hello' })
    expect(res.revision).toBe(T0.toISOString())
  })
})

describe('update_note', () => {
  let ctx
  beforeEach(() => {
    ctx = makePrisma()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('writes when expectedRevision matches, bumps revision, returns it', async () => {
    const res = await callTool(ctx.prisma, 'update_note', {
      id: 'n1',
      content: 'Agent',
      expectedRevision: T0.toISOString(),
    })
    expect(ctx.state.note.content).toBe('Agent')
    expect(res.content).toBe('Agent')
    expect(res.revision).toBe(ctx.state.note.contentUpdatedAt.toISOString())
    expect(res.revision).not.toBe(T0.toISOString())
    expect(ctx.state.note.contentUpdatedAt.getTime()).toBe(ctx.state.note.updatedAt.getTime())
    expect(ctx.prisma.note.updateMany).toHaveBeenCalledTimes(1)
    expect(ctx.prisma.note.updateMany.mock.calls[0][0].where.contentUpdatedAt.getTime()).toBe(
      T0.getTime(),
    )
  })

  it('refuses a stale revision and leaves the note untouched', async () => {
    ctx.state.note.contentUpdatedAt = T1 // user edited meanwhile
    ctx.state.note.content = 'User edit'
    const err = await expectConflict(
      callTool(ctx.prisma, 'update_note', {
        id: 'n1',
        content: 'Agent',
        expectedRevision: T0.toISOString(),
      }),
    )
    expect(err.message).toContain(T1.toISOString())
    expect(ctx.state.note.content).toBe('User edit')
    expect(ctx.state.note.contentUpdatedAt).toBe(T1)
    expect(ctx.prisma.note.updateMany).not.toHaveBeenCalled()
    expect(ctx.prisma.note.update).not.toHaveBeenCalled()
    expect(ctx.state.history).toHaveLength(0)
  })

  it('treats updateMany count 0 (race after the read) as a conflict, without history', async () => {
    ctx.prisma.note.updateMany.mockImplementationOnce(async () => {
      ctx.state.note.contentUpdatedAt = T1 // user wins the race
      ctx.state.note.content = 'User edit'
      return { count: 0 }
    })
    await expectConflict(
      callTool(ctx.prisma, 'update_note', {
        id: 'n1',
        content: 'Agent',
        expectedRevision: T0.toISOString(),
      }),
    )
    expect(ctx.state.note.content).toBe('User edit')
    expect(ctx.state.history).toHaveLength(0)
  })

  it('reports not found (not a conflict) for a missing or trashed note', async () => {
    const e1 = await callTool(ctx.prisma, 'update_note', {
      id: 'nope',
      content: 'x',
      expectedRevision: T0.toISOString(),
    }).catch((e) => e)
    expect(e1.isError).toBe(true)
    expect(e1.message).toMatch(/Note not found/)
    ctx.state.note.trashedAt = T1
    const e2 = await callTool(ctx.prisma, 'update_note', { id: 'n1', content: 'x' }).catch((e) => e)
    expect(e2.message).toMatch(/Note not found/)
  })

  it('not-found after updateMany count 0 is distinguished from conflict', async () => {
    ctx.prisma.note.updateMany.mockImplementationOnce(async () => {
      ctx.state.note.trashedAt = T1
      return { count: 0 }
    })
    const err = await callTool(ctx.prisma, 'update_note', {
      id: 'n1',
      content: 'x',
      expectedRevision: T0.toISOString(),
    }).catch((e) => e)
    expect(err.message).toMatch(/Note not found/)
  })

  it('rejects an invalid expectedRevision with InvalidParams and writes nothing', async () => {
    for (const bad of ['not-a-date', '', 42]) {
      const err = await callTool(ctx.prisma, 'update_note', {
        id: 'n1',
        content: 'x',
        expectedRevision: bad,
      }).catch((e) => e)
      expect(err.isError).toBe(true)
      expect(err.message).toMatch(/expectedRevision/)
    }
    expect(ctx.state.note.content).toBe('Original')
    expect(ctx.prisma.note.update).not.toHaveBeenCalled()
    expect(ctx.prisma.note.updateMany).not.toHaveBeenCalled()
  })

  it('writes without expectedRevision exactly as before (plain update)', async () => {
    ctx.state.note.contentUpdatedAt = T1
    const res = await callTool(ctx.prisma, 'update_note', { id: 'n1', content: 'Agent' })
    expect(res.content).toBe('Agent')
    expect(ctx.prisma.note.update).toHaveBeenCalledTimes(1)
    expect(ctx.prisma.note.updateMany).not.toHaveBeenCalled()
  })

  it('does not bump contentUpdatedAt for non-content changes', async () => {
    await callTool(ctx.prisma, 'update_note', {
      id: 'n1',
      color: 'red',
      expectedRevision: T0.toISOString(),
    })
    expect(ctx.state.note.color).toBe('red')
    expect(ctx.state.note.contentUpdatedAt).toBe(T0)
    expect(ctx.state.history).toHaveLength(0)
  })

  it('snapshots the previous version in NoteHistory when content changes', async () => {
    await callTool(ctx.prisma, 'update_note', {
      id: 'n1',
      content: 'Agent',
      expectedRevision: T0.toISOString(),
    })
    expect(ctx.state.history).toHaveLength(1)
    expect(ctx.state.history[0]).toMatchObject({
      noteId: 'n1',
      userId: UID,
      version: 1,
      reason: 'mcp:update_note',
      title: 'Title',
      content: 'Original',
      color: 'default',
      type: 'richtext',
      size: 'small',
      isMarkdown: false,
    })
    await callTool(ctx.prisma, 'update_note', { id: 'n1', title: 'New title' })
    expect(ctx.state.history).toHaveLength(2)
    expect(ctx.state.history[1]).toMatchObject({ version: 2, content: 'Agent', title: 'Title' })
  })

  it('does not snapshot when the note has history disabled or nothing changed', async () => {
    await callTool(ctx.prisma, 'update_note', { id: 'n1', content: 'Original' })
    expect(ctx.state.history).toHaveLength(0)
    ctx.state.note.historyEnabled = false
    await callTool(ctx.prisma, 'update_note', { id: 'n1', content: 'Other' })
    expect(ctx.state.history).toHaveLength(0)
  })

  it('a failing snapshot is logged and does not block the write', async () => {
    ctx.prisma.noteHistory.create.mockRejectedValue(new Error('boom'))
    const res = await callTool(ctx.prisma, 'update_note', { id: 'n1', content: 'Agent' })
    expect(res.content).toBe('Agent')
    expect(ctx.state.note.content).toBe('Agent')
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('[HISTORY]'),
      expect.any(Error),
    )
  })
})

describe('append_to_note', () => {
  let ctx
  beforeEach(() => {
    ctx = makePrisma()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('appends with the right revision, bumps contentUpdatedAt, snapshots, returns revision', async () => {
    const res = await callTool(ctx.prisma, 'append_to_note', {
      id: 'n1',
      content: 'More',
      expectedRevision: T0.toISOString(),
    })
    expect(ctx.state.note.content).toBe('Original\n\nMore')
    expect(res).toMatchObject({ success: true, id: 'n1' })
    expect(res.revision).toBe(ctx.state.note.contentUpdatedAt.toISOString())
    expect(res.revision).not.toBe(T0.toISOString())
    expect(ctx.state.history).toHaveLength(1)
    expect(ctx.state.history[0]).toMatchObject({
      content: 'Original',
      reason: 'mcp:append_to_note',
    })
  })

  it('refuses a stale revision', async () => {
    ctx.state.note.contentUpdatedAt = T1
    await expectConflict(
      callTool(ctx.prisma, 'append_to_note', {
        id: 'n1',
        content: 'More',
        expectedRevision: T0.toISOString(),
      }),
    )
    expect(ctx.state.note.content).toBe('Original')
    expect(ctx.state.history).toHaveLength(0)
  })

  it('works without a revision', async () => {
    const res = await callTool(ctx.prisma, 'append_to_note', { id: 'n1', content: 'More' })
    expect(res.success).toBe(true)
    expect(ctx.state.note.content).toBe('Original\n\nMore')
    expect(ctx.state.note.contentUpdatedAt.getTime()).toBe(ctx.state.note.updatedAt.getTime())
  })
})

describe('find_and_update_note', () => {
  let ctx
  beforeEach(() => {
    ctx = makePrisma()
    ctx.prisma.$queryRawUnsafe.mockResolvedValue([
      { id: 'n1', title: 'Title', content: 'Original' },
    ])
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it.each([
    ['append', 'Original\n\nNew'],
    ['prepend', 'New\n\nOriginal'],
    ['replace', 'New'],
  ])('%s with the right revision', async (operation, expected) => {
    const res = await callTool(ctx.prisma, 'find_and_update_note', {
      query: 'x',
      newContent: 'New',
      operation,
      expectedRevision: T0.toISOString(),
    })
    expect(ctx.state.note.content).toBe(expected)
    expect(res).toMatchObject({ success: true, noteId: 'n1', operation })
    expect(res.revision).toBe(ctx.state.note.contentUpdatedAt.toISOString())
    expect(ctx.state.history[0]).toMatchObject({
      content: 'Original',
      reason: 'mcp:find_and_update_note',
    })
  })

  it('refuses a stale revision', async () => {
    ctx.state.note.contentUpdatedAt = T1
    await expectConflict(
      callTool(ctx.prisma, 'find_and_update_note', {
        query: 'x',
        newContent: 'New',
        operation: 'replace',
        expectedRevision: T0.toISOString(),
      }),
    )
    expect(ctx.state.note.content).toBe('Original')
  })

  it('works without a revision', async () => {
    await callTool(ctx.prisma, 'find_and_update_note', { query: 'x', newContent: 'New' })
    expect(ctx.state.note.content).toBe('Original\n\nNew')
    expect(ctx.state.note.contentUpdatedAt.getTime()).toBe(ctx.state.note.updatedAt.getTime())
  })
})

describe('input validation keeps expectedRevision', () => {
  it.each([
    ['update_note', { id: 'n1', content: 'x' }],
    ['append_to_note', { id: 'n1', content: 'x' }],
    ['find_and_update_note', { query: 'q', newContent: 'x' }],
  ])('%s accepts and passes expectedRevision through', (tool, base) => {
    const res = validateAndSanitize(tool, { ...base, expectedRevision: T0.toISOString() })
    expect(res.success).toBe(true)
    expect(res.data.expectedRevision).toBe(T0.toISOString())
  })
})
