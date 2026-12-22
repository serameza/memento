import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import prisma from '@/lib/prisma'
import { studyPlannerService } from '@/lib/ai/services/study-planner.service'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { markAiUsage } from '@/lib/ai/usage/context'
import { detectUserLanguage } from '@/lib/i18n/detect-user-language'

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { notebookId, examDate } = await request.json()
    if (!notebookId || !examDate) {
      return NextResponse.json({ error: 'notebookId and examDate are required' }, { status: 400 })
    }

    if (!(await hasUserAiConsent())) return aiConsentForbiddenResponse()

    markAiUsage({ userId: session.user.id, feature: 'reformulate' })

    const notes = (await prisma.note.findMany({
      where: { notebookId, trashedAt: null, userId: session.user.id },
      select: { id: true, title: true, reminder: true },
      orderBy: { order: 'asc' },
    })) as Array<{ id: string; title: string | null; reminder: Date | null }>

    if (notes.length === 0) {
      return NextResponse.json({ error: 'No notes found in notebook' }, { status: 400 })
    }

    const notesForService = notes.map((n) => ({ id: n.id, title: n.title ?? '' }))
    const plan = await studyPlannerService.generate(
      notesForService,
      examDate,
      await detectUserLanguage(),
    )

    // Set the first occurrence reminder for each note (subsequent occurrences ignored).
    // Never overwrite a reminder the user already set in the future; only touch notes
    // of this notebook that belong to the user (the LLM output is not trusted).
    const now = new Date()
    const notesById = new Map(notes.map((n) => [n.id, n]))
    const seenNoteIds = new Set<string>()
    let remindersSet = 0
    let remindersSkipped = 0
    for (const day of plan.days) {
      for (const noteId of day.noteIds) {
        if (seenNoteIds.has(noteId)) continue
        seenNoteIds.add(noteId)
        const note = notesById.get(noteId)
        if (!note) continue
        if (note.reminder && note.reminder.getTime() > now.getTime()) {
          remindersSkipped++
          continue
        }
        try {
          const reminderDate = new Date(day.date)
          if (Number.isNaN(reminderDate.getTime())) continue
          reminderDate.setHours(9, 0, 0, 0)
          await prisma.note.update({
            where: { id: noteId, userId: session.user.id },
            data: { reminder: reminderDate },
          })
          remindersSet++
        } catch {
          // one reminder that cannot be set must not lose the plan
        }
      }
    }

    return NextResponse.json({ ...plan, remindersSet, remindersSkipped })
  } catch (error: any) {
    console.error('[Study Planner] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to generate study plan' },
      { status: 500 },
    )
  }
}
