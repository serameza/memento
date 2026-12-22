import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { auth } from '@/auth'
import { boardLanguage, noteRefLine } from '@/lib/brainstorm/board-language'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { sessionId } = await params

    const brainstormSession = await prisma.brainstormSession.findFirst({
      where: {
        id: sessionId,
        OR: [{ userId: session.user.id }, { participants: { some: { userId: session.user.id } } }],
      },
      include: {
        ideas: {
          orderBy: [{ waveNumber: 'asc' }, { createdAt: 'asc' }],
          include: {
            noteRefs: {
              include: {
                note: { select: { id: true, title: true } },
              },
            },
          },
        },
      },
    })

    if (!brainstormSession) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    if (brainstormSession.exportedNoteId) {
      // Only the author of the export gets it back: the note is private, edits included.
      const existingNote = await prisma.note.findFirst({
        where: { id: brainstormSession.exportedNoteId, userId: session.user.id },
      })
      if (existingNote) {
        return NextResponse.json({ success: true, data: existingNote })
      }
    }

    const { code: language, t } = await boardLanguage(brainstormSession.seedIdea)
    const waveLabels: Record<number, string> = {
      1: `🔄 ${t('brainstorm.legendWave1')}`,
      2: `🔗 ${t('brainstorm.legendWave2')}`,
      3: `💥 ${t('brainstorm.legendWave3')}`,
    }

    const activeIdeas = brainstormSession.ideas.filter((i) => i.status !== 'dismissed')
    const convertedIdeas = brainstormSession.ideas.filter((i) => i.status === 'converted')
    const dismissedCount = brainstormSession.ideas.filter((i) => i.status === 'dismissed').length

    let markdown = `# ${brainstormSession.seedIdea}\n\n`
    markdown += `> ${brainstormSession.createdAt.toLocaleDateString(language, { dateStyle: 'long' })}\n\n`
    markdown += `---\n\n`
    markdown += `- **${t('brainstorm.pptxGenerated')}** — ${activeIdeas.length}\n`
    markdown += `- **${t('brainstorm.pptxConvertedNotes')}** — ${convertedIdeas.length}\n`
    markdown += `- **${t('brainstorm.pptxRejected')}** — ${dismissedCount}\n\n`

    for (let wave = 1; wave <= 3; wave++) {
      const waveIdeas = activeIdeas.filter((i) => i.waveNumber === wave)
      if (waveIdeas.length === 0) continue

      markdown += `## ${waveLabels[wave]}\n\n`
      for (const idea of waveIdeas) {
        const statusIcon =
          idea.status === 'converted' ? '✅' : idea.status === 'dismissed' ? '❌' : '💡'
        markdown += `### ${statusIcon} ${idea.title}\n`
        markdown += `${idea.description}\n\n`
        if (idea.connectionToSeed) {
          markdown += `- **${t('brainstorm.originConnection')}** — ${idea.connectionToSeed}\n`
        }
        if (idea.noveltyScore) {
          markdown += `- **${t('brainstorm.novelty')}** — ${idea.noveltyScore}/10\n`
        }

        const validRefs = (idea.noteRefs || []).filter((r) => r.noteId && r.note)
        if (validRefs.length > 0) {
          markdown += `- **${t('brainstorm.ideaOrigin')}**\n`
          for (const ref of validRefs) {
            markdown += `  ${noteRefLine(ref, t)}\n`
          }
        }

        if (idea.convertedToNoteId) {
          markdown += `- **${t('brainstorm.convertedToNoteStatus')}** — [${idea.title}](note:${idea.convertedToNoteId})\n`
        }
        if (idea.parentIdeaId) {
          const parent = brainstormSession.ideas.find((i) => i.id === idea.parentIdeaId)
          if (parent) {
            markdown += `- **${t('brainstorm.respondsTo')}** — ${parent.title}\n`
          }
        }
        markdown += `\n`
      }
    }

    const allReferencedNoteIds = new Set<string>()
    for (const idea of brainstormSession.ideas) {
      for (const ref of idea.noteRefs || []) {
        if (ref.noteId) allReferencedNoteIds.add(ref.noteId)
      }
    }

    if (allReferencedNoteIds.size > 0) {
      markdown += `---\n\n## ${t('serverMessages.referencedNotes')}\n\n`
      const refNotes = await prisma.note.findMany({
        where: { id: { in: Array.from(allReferencedNoteIds) } },
        select: { id: true, title: true },
      })
      for (const note of refNotes) {
        const refsForNote = brainstormSession.ideas.flatMap((i) =>
          (i.noteRefs || []).filter((r) => r.noteId === note.id),
        )
        const accepted = refsForNote.filter((r) => r.verdict === 'accepted').length
        const dismissed = refsForNote.filter((r) => r.verdict === 'dismissed').length
        const verdictStr =
          accepted > 0 ? `✅ ${accepted}` : dismissed > 0 ? `❌ ${dismissed}` : '⏳'
        markdown += `- [${note.title || t('notes.untitled')}](note:${note.id}) — ${verdictStr}\n`
      }
      markdown += `\n`
    }

    if (convertedIdeas.length > 0) {
      markdown += `## ${t('brainstorm.pptxConvertedNotes')}\n\n`
      const convertedNoteIds = convertedIdeas
        .map((i) => i.convertedToNoteId)
        .filter(Boolean) as string[]

      if (convertedNoteIds.length > 0) {
        const notes = await prisma.note.findMany({
          where: { id: { in: convertedNoteIds } },
          select: { id: true, title: true },
        })
        for (const note of notes) {
          markdown += `- [${note.title || t('notes.untitled')}](note:${note.id})\n`
        }
      }
    }

    const notebookName =
      brainstormSession.seedIdea.length > 40
        ? brainstormSession.seedIdea.substring(0, 40).trim() + '…'
        : brainstormSession.seedIdea

    let notebook = await prisma.notebook.findFirst({
      where: { userId: session.user.id, name: notebookName, trashedAt: null },
    })

    if (!notebook) {
      const notebookCount = await prisma.notebook.count({
        where: { userId: session.user.id, trashedAt: null },
      })
      notebook = await prisma.notebook.create({
        data: {
          userId: session.user.id,
          name: notebookName,
          order: notebookCount,
          icon: 'wind',
        },
      })
    }

    const note = await prisma.note.create({
      data: {
        userId: session.user.id,
        title: t('serverMessages.brainstormSynthesis').replace('{title}', () =>
          brainstormSession.seedIdea.slice(0, 50),
        ),
        content: markdown,
        type: 'markdown',
        labels: JSON.stringify(['brainstorm', 'export']),
        notebookId: notebook.id,
      },
    })

    // A participant's own export does not replace the one the session already points to.
    if (!brainstormSession.exportedNoteId || brainstormSession.userId === session.user.id) {
      await prisma.brainstormSession.update({
        where: { id: sessionId },
        data: { exportedNoteId: note.id },
      })
    }

    return NextResponse.json(
      { success: true, data: { ...note, _notebookName: notebookName } },
      { status: 201 },
    )
  } catch (error) {
    console.error('Error exporting brainstorm:', error)
    return NextResponse.json({ error: 'Failed to export brainstorm' }, { status: 500 })
  }
}
