import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { auth } from '@/auth'
import { hasUserAiConsent } from '@/lib/consent/server-consent'
import { z } from 'zod'
import {
  usageOwnerFromSession,
  verifyParticipant,
  logActivity,
  resolveAiContextUserId,
  captureSnapshot,
} from '@/lib/brainstorm-collab'
import { embeddingService } from '@/lib/ai/services/embedding.service'
import { runLaneForUser } from '@/lib/ai/provider-for-user'
import { getSystemConfig } from '@/lib/config'
import { emitToSession } from '@/lib/socket-emit'
import { markAiUsage } from '@/lib/ai/usage/context'

const manualSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  parentIdeaId: z.string().optional(),
  locale: z.string().optional(),
})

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
    const { isParticipant } = await verifyParticipant(sessionId, session.user.id, 'editor')

    if (!isParticipant) {
      return NextResponse.json({ error: 'No edit permission' }, { status: 403 })
    }

    const body = await request.json()
    const { title, description, parentIdeaId, locale } = manualSchema.parse(body)

    const brainstormSession = await prisma.brainstormSession.findFirst({
      where: { id: sessionId },
    })

    if (!brainstormSession) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    const { usageOwnerId, isGuestActor } = usageOwnerFromSession(
      brainstormSession.userId,
      session.user.id,
    )

    let wave = 1
    let parentIdea: any = null
    if (parentIdeaId) {
      parentIdea = await prisma.brainstormIdea.findFirst({
        where: { id: parentIdeaId, sessionId },
      })
      if (parentIdea) {
        wave = Math.min((parentIdea.waveNumber || 1) + 1, 3)
      }
    }

    const existingIdeas = await prisma.brainstormIdea.count({
      where: { sessionId, waveNumber: wave },
    })
    const angle = (existingIdeas % 4) * ((2 * Math.PI) / 4) + Math.random() * 0.5
    const radius = wave * 200 + Math.random() * 50

    const idea = await prisma.brainstormIdea.create({
      data: {
        sessionId,
        waveNumber: wave,
        title,
        description: description || '',
        connectionToSeed: parentIdea
          ? `Manual response to "${(parentIdea.title || '').substring(0, 40)}"`
          : 'Manual idea added by participant',
        noveltyScore: null,
        parentIdeaId: parentIdeaId || null,
        createdBy: session.user.id,
        createdByType: 'human',
        positionX: Math.cos(angle) * radius,
        positionY: Math.sin(angle) * radius,
      },
    })

    // Without consent to AI processing the idea is added as is: no enrichment, no related notes.
    const enrichBlocked = !(await hasUserAiConsent())
    if (!enrichBlocked) markAiUsage({ userId: usageOwnerId, feature: 'brainstorm_enrich' })

    // A guest only ever sees notes the host attached to the session.
    let relatedNoteIds: string[] = []
    if (!enrichBlocked) {
      try {
        const { isGuest, publicNoteIds, aiUserId } = await resolveAiContextUserId(
          sessionId,
          session.user.id,
        )

        if (isGuest && (!publicNoteIds || publicNoteIds.length === 0)) {
          // Guest without public notes: skip the vector search
          relatedNoteIds = []
        } else {
          const embedding = await embeddingService.generateEmbedding(
            `${title} ${description || ''}`,
          )
          const vectorStr = embeddingService.toVectorString(embedding.embedding)

          let results: any[]
          if (isGuest && publicNoteIds && publicNoteIds.length > 0) {
            // Guest: public notes only
            results = (await prisma.$queryRawUnsafe(
              `SELECT n.id
             FROM "NoteEmbedding" e
             JOIN "Note" n ON n.id = e."noteId"
             WHERE n.id = ANY($2::text[]) AND n."userId" = $3 AND n."trashedAt" IS NULL
             ORDER BY e.embedding::vector <=> $1::vector
             LIMIT 3`,
              vectorStr,
              publicNoteIds.map(String),
              aiUserId,
            )) as any[]
          } else {
            // Host: full access
            results = (await prisma.$queryRawUnsafe(
              `SELECT n.id
             FROM "NoteEmbedding" e
             JOIN "Note" n ON n.id = e."noteId"
             WHERE n."userId" = $1 AND n."trashedAt" IS NULL
             ORDER BY e.embedding::vector <=> $2::vector
             LIMIT 3`,
              aiUserId,
              vectorStr,
            )) as any[]
          }
          relatedNoteIds = results.map((r: any) => r.id)
        }
      } catch (vectorErr) {
        console.error('[manual-idea] vector context search failed:', vectorErr)
      }
    }

    if (relatedNoteIds.length > 0) {
      const notes = await prisma.note.findMany({
        where: { id: { in: relatedNoteIds }, userId: brainstormSession.userId },
        select: { id: true, title: true },
      })
      for (const note of notes) {
        await prisma.brainstormNoteRef.create({
          data: {
            ideaId: idea.id,
            noteId: note.id,
            relation: 'extends',
            explanation: `Manual idea — related to your note "${note.title}"`,
          },
        })
      }
      await prisma.brainstormIdea.update({
        where: { id: idea.id },
        data: { relatedNoteIds: JSON.stringify(relatedNoteIds) },
      })
    }

    await logActivity(sessionId, 'manual_idea', session.user.id, {
      ideaTitle: title,
      ideaId: idea.id,
    })

    await emitToSession(sessionId, 'activity:new', {
      action: 'manual_idea',
      userId: session.user.id,
      userName: session.user.name || 'Guest',
      details: { ideaTitle: title, ideaId: idea.id },
    })

    await captureSnapshot(sessionId, `Manual idea: ${title}`).catch(() => {})

    // Answer right away; the AI enrichment runs in the background
    // and the client hears about it by socket: idea:ai_processing → idea:ai_completed | idea:ai_failed
    const immediateResponse = NextResponse.json(
      { success: true, data: { ideaId: idea.id, title, status: 'ai_processing' } },
      { status: 201 },
    )

    // Capture values before the async closure (session.user may be undefined later)
    const requestingUserId = session.user!.id

    const enrichAsync = async () => {
      if (enrichBlocked) {
        await emitToSession(sessionId, 'idea:ai_failed', {
          ideaId: idea.id,
          reason: 'ai_consent_required',
          isGuestActor,
          usageOwnerId,
        })
        return
      }

      try {
        // Tell the room the AI is working on this node (pulsing border)
        await emitToSession(sessionId, 'idea:ai_processing', {
          ideaId: idea.id,
          triggeredBy: requestingUserId,
        })

        const config = await getSystemConfig()
        const lang =
          locale === 'fr'
            ? 'French'
            : locale === 'es'
              ? 'Spanish'
              : locale === 'de'
                ? 'German'
                : locale === 'it'
                  ? 'Italian'
                  : locale === 'pt'
                    ? 'Portuguese'
                    : locale === 'ja'
                      ? 'Japanese'
                      : locale === 'ko'
                        ? 'Korean'
                        : locale === 'zh'
                          ? 'Chinese'
                          : locale === 'ar'
                            ? 'Arabic'
                            : "the user's language"

        const enrichPrompt = `You are an idea enrichment assistant. Given a user's raw brainstorm idea and context, produce a JSON object with:
- "enrichedTitle": a polished, concise version of the title (max 60 chars)
- "enrichedDescription": an expanded 2-3 sentence description that develops the idea further
- "connectionToSeed": a 1-sentence explanation of how this idea connects to the seed topic
- "noveltyScore": a number 1-10 rating how novel/original this idea is

IMPORTANT: You MUST write ALL text in ${lang}.

Seed topic: "${brainstormSession.seedIdea}"
${parentIdea ? `Parent idea this responds to: "${parentIdea.title}"` : ''}
User's raw idea title: "${title}"
User's raw description: "${description || 'none provided'}"

Respond ONLY with the JSON object, no markdown.`

        const { result: raw } = await runLaneForUser('tags', config, usageOwnerId, (provider) =>
          provider.generateText(enrichPrompt),
        )
        const cleaned = raw
          .replace(/```json\n?/g, '')
          .replace(/```\n?/g, '')
          .trim()
        const enriched = JSON.parse(cleaned)

        const enrichedTitle = enriched.enrichedTitle?.substring(0, 60) || title
        const enrichedDescription = enriched.enrichedDescription || description || ''
        const connectionToSeed = enriched.connectionToSeed || 'Manual idea added by participant'
        const noveltyScore = enriched.noveltyScore || null

        await prisma.brainstormIdea.update({
          where: { id: idea.id },
          data: {
            title: enrichedTitle,
            description: enrichedDescription,
            connectionToSeed,
            noveltyScore,
          },
        })

        await emitToSession(sessionId, 'idea:ai_completed', {
          ideaId: idea.id,
          title: enrichedTitle,
          description: enrichedDescription,
          noveltyScore,
          connectionToSeed,
        })
      } catch (enrichError) {
        console.error('Enrichment failed, keeping raw idea:', enrichError)
        // Report the failure: the node stays in its degraded state
        await emitToSession(sessionId, 'idea:ai_failed', { ideaId: idea.id })
      }
    }

    // setImmediate so that the HTTP response is not held up
    setImmediate(() => {
      enrichAsync()
    })

    return immediateResponse
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues }, { status: 400 })
    }
    console.error('Error adding manual idea:', error)
    return NextResponse.json({ error: 'Failed to add idea' }, { status: 500 })
  }
}
