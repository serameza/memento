import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { aiConsentForbiddenResponse, hasUserAiConsent } from '@/lib/consent/server-consent'
import { logAuditEvent, getClientIp } from '@/lib/audit-log'
import { encodeSlideIntent, normalizeIntent } from '@/lib/slides/intent'
import { resolveSlideTheme } from '@/lib/slides/themes'
import { getServerTranslator } from '@/lib/i18n/server-translator'

type GenerateType = 'slide-generator' | 'excalidraw-generator'

const TYPE_DEFAULTS: Record<
  GenerateType,
  {
    role: string
    tools: string[]
    maxSteps: number
  }
> = {
  'slide-generator': {
    // Unused by the slide pipeline (lib/slides), which makes one structured call.
    role: '',
    tools: [],
    maxSteps: 1,
  },
  'excalidraw-generator': {
    // Unused by the diagram pipeline (diagram-generator.service), which makes one structured call.
    role: '',
    tools: [],
    maxSteps: 1,
  },
}

// ─── POST : kick off generation (fire-and-forget) ──────────────────────────
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const userId = session.user.id
  const t = await getServerTranslator()
  if (!(await hasUserAiConsent())) {
    return aiConsentForbiddenResponse()
  }

  const body = await req.json()
  const { noteId, notebookId, type, theme, style, language } = body as {
    noteId?: string
    /** Slides only: builds one deck from the notes of this notebook */
    notebookId?: string
    type: GenerateType
    theme?: string
    style?: string
    language?: string
  }
  const slideIntent = type === 'slide-generator' ? normalizeIntent(body) : null

  if ((!noteId && !notebookId) || !type || !TYPE_DEFAULTS[type]) {
    return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 })
  }
  if (notebookId && type !== 'slide-generator') {
    return NextResponse.json(
      { error: 'notebookId is only allowed for presentations' },
      { status: 400 },
    )
  }

  let noteCountForPack = 1
  if (notebookId) {
    noteCountForPack = await prisma.note.count({
      where: {
        notebookId,
        userId,
        isArchived: false,
        trashedAt: null,
      },
    })
    if (noteCountForPack < 1) {
      return NextResponse.json({ error: t('serverMessages.notebookNotFound') }, { status: 404 })
    }
  }

  let note: { id: string; title: string | null; notebookId: string | null } | null = null
  if (noteId) {
    note = await prisma.note.findFirst({
      where: { id: noteId, userId },
      select: { id: true, title: true, notebookId: true },
    })
    if (!note) {
      return NextResponse.json({ error: t('serverMessages.noteNotFound') }, { status: 404 })
    }
  } else if (notebookId) {
    const notebook = await prisma.notebook.findFirst({
      where: { id: notebookId, userId },
      select: { id: true, name: true },
    })
    if (!notebook) {
      return NextResponse.json({ error: t('serverMessages.notebookNotFound') }, { status: 404 })
    }
    note = {
      id: notebookId,
      title: notebook.name,
      notebookId,
    }
  }

  if (!note) {
    return NextResponse.json({ error: 'Source not found' }, { status: 404 })
  }

  const feature = type === 'slide-generator' ? 'slide_generate' : 'excalidraw_generate'

  const defaults = TYPE_DEFAULTS[type]
  const isFr = language === 'French'
  const role = defaults.role

  const agentName =
    type === 'slide-generator'
      ? `${isFr ? 'Présentation' : 'Slides'} — ${(note.title || 'Note').substring(0, 40)}`
      : `${isFr ? 'Diagramme' : 'Diagram'} — ${(note.title || 'Note').substring(0, 40)}`

  const sourceNotebookId = notebookId || note.notebookId || undefined
  const agent = await prisma.agent.create({
    data: {
      name: agentName,
      type,
      role,
      description: slideIntent ? encodeSlideIntent(slideIntent) : undefined,
      tools: JSON.stringify(defaults.tools),
      maxSteps: defaults.maxSteps,
      frequency: 'one-shot',
      isEnabled: true,
      sourceNoteIds: noteId ? JSON.stringify([noteId]) : JSON.stringify([]),
      sourceNotebookId: notebookId ? notebookId : undefined,
      targetNotebookId: sourceNotebookId,
      slideTheme:
        type === 'slide-generator' ? (resolveSlideTheme(theme) ?? 'auto') : (theme ?? 'auto'),
      slideStyle: style ?? 'default',
      userId,
    },
  })

  // ── Fire and forget — do NOT await so the HTTP response returns immediately ──
  // In Node.js / Docker self-hosted, the process keeps running after response.
  import('@/lib/ai/services/agent-executor.service')
    .then(({ executeAgent }) => executeAgent(agent.id, userId))
    .catch((err) => console.error('[run-for-note] Background agent error:', err))

  logAuditEvent({
    userId,
    action: 'AI_REQUEST',
    resource: feature,
    metadata: {
      agentId: agent.id,
      noteId: noteId ?? null,
      notebookId: notebookId ?? null,
    },
    ip: getClientIp(req),
  })

  return NextResponse.json({
    success: true,
    agentId: agent.id,
    status: 'running',
  })
}

// ─── GET : poll current agent status ──────────────────────────────────────
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const userId = session.user.id

  const agentId = req.nextUrl.searchParams.get('agentId')
  if (!agentId) {
    return NextResponse.json({ error: 'agentId is required' }, { status: 400 })
  }

  // Verify ownership
  const agent = await prisma.agent.findFirst({
    where: { id: agentId, userId },
    select: { id: true },
  })
  if (!agent) {
    return NextResponse.json({ error: 'Agent not found' }, { status: 404 })
  }

  // Return latest action for this agent
  const action = await prisma.agentAction.findFirst({
    where: { agentId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, status: true, result: true, log: true, input: true, createdAt: true },
  })

  if (!action) {
    // Action not created yet (race condition in first poll) — still running
    return NextResponse.json({ status: 'running' })
  }

  // Detect stale running actions (killed by process restart or hot-reload)
  const GENERATION_TIMEOUT_MS = 8 * 60 * 1000 // 8 minutes
  if (action.status === 'running') {
    const ageMs = Date.now() - new Date(action.createdAt).getTime()
    if (ageMs > GENERATION_TIMEOUT_MS) {
      await prisma.agentAction
        .update({
          where: { id: action.id },
          data: { status: 'failure', log: 'Generation timed out (process restart)' },
        })
        .catch(() => {
          /* best-effort */
        })
      return NextResponse.json({
        status: 'failure',
        actionId: action.id,
        error: (await getServerTranslator())('serverMessages.generationExpired'),
      })
    }
  }

  // If success, find canvasId from the related canvas (result stores canvas id)
  let canvasId: string | null = null
  let noteId: string | null = null
  let fixes: unknown[] | undefined
  if (action.status === 'success' && action.result) {
    // result field: the executor stores canvas.id or note.id
    const canvas = await prisma.canvas.findFirst({
      where: { id: action.result },
      select: { id: true },
    })
    if (canvas) {
      canvasId = canvas.id
      // Slides: corrections the checks applied to the draft, stored as codes by the executor.
      try {
        const input = action.input ? JSON.parse(action.input) : null
        if (Array.isArray(input?.fixes)) fixes = input.fixes
      } catch {
        // Older runs have no readable record: nothing to report.
      }
    } else {
      noteId = action.result
    }
  }

  return NextResponse.json({
    status: action.status, // 'running' | 'success' | 'failure'
    actionId: action.id,
    canvasId,
    noteId,
    fixes,
    error: action.status === 'failure' ? action.log || 'Erreur inconnue' : undefined,
  })
}
