import 'server-only'
import { randomBytes } from 'node:crypto'
import { Prisma } from '@prisma/client'
import type { SupportedLanguage } from '@/lib/i18n/languages'
import { getTranslationValue, loadTranslations } from '@/lib/i18n/load-translations'
import prisma from '@/lib/prisma'
import { rateLimitByIp } from '@/lib/rate-limit'
import { serializePropertyValue } from '@/lib/structured-views/property-utils'
import { getHashColor } from '@/lib/utils'
import { exampleNotes, type ExampleNote, type ExampleNotebook } from './example-notes'
import { DEMO_ACCOUNT_HOURS, DEMO_MAX_ACCOUNTS, DEMO_STARTS_PER_HOUR } from './mode'

const HOUR_MS = 60 * 60 * 1000

/** On: what simulated-ai.ts imitates. The rest would only lead to errors, without an AI service. */
const AI_SETTINGS = {
  titleSuggestions: true,
  autoLabeling: true,
  semanticSearch: false,
  paragraphRefactor: false,
  memoryEcho: false,
  languageDetection: false,
}

/** The board of a notebook: one field, whose values are the columns. */
async function addBoard(
  tx: Prisma.TransactionClient,
  notebookId: string,
  { name, options }: { name: string; options: string[] },
): Promise<{ propertyId: string; options: string[] }> {
  const { id, properties } = await tx.notebookSchema.create({
    data: {
      notebookId,
      properties: {
        create: { name, type: 'select', options: JSON.stringify(options), position: 0 },
      },
    },
    select: { id: true, properties: { select: { id: true } } },
  })
  const propertyId = properties[0].id
  await tx.notebookSchema.update({
    where: { id },
    data: { viewSettings: JSON.stringify({ kanbanGroupPropertyId: propertyId }) },
  })
  return { propertyId, options }
}

/** Without a notebook, the note goes to the inbox. */
async function addNote(
  tx: Prisma.TransactionClient,
  userId: string,
  note: ExampleNote,
  {
    date,
    order,
    language,
    notebookId,
  }: { date: Date; order: number; language: SupportedLanguage; notebookId?: string },
): Promise<void> {
  await tx.note.create({
    data: {
      id: note.id,
      title: note.title,
      content: note.content,
      images: note.image ? JSON.stringify([note.image]) : null,
      userId,
      notebookId,
      order,
      isDemo: true,
      language,
      languageConfidence: 1,
      isPinned: note.isPinned ?? false,
      reminder: note.hasReminder ? new Date(date.getTime() + 20 * HOUR_MS) : null,
      labels: note.labels.length > 0 ? JSON.stringify(note.labels) : null,
      labelRelations: notebookId
        ? { connect: note.labels.map((name) => ({ notebookId_name: { notebookId, name } })) }
        : undefined,
      createdAt: date,
      updatedAt: date,
      contentUpdatedAt: date,
    },
  })
}

async function addNotebook(
  tx: Prisma.TransactionClient,
  userId: string,
  notebook: ExampleNotebook,
  order: number,
  createdAt: Date,
  language: SupportedLanguage,
): Promise<void> {
  const { id: notebookId } = await tx.notebook.create({
    data: {
      userId,
      name: notebook.name,
      icon: notebook.icon,
      color: notebook.color,
      viewMode: notebook.view,
      order,
    },
    select: { id: true },
  })
  const board = notebook.status && (await addBoard(tx, notebookId, notebook.status))
  const labels = [...new Set(notebook.notes.flatMap((note) => note.labels))]
  await tx.label.createMany({
    data: labels.map((name) => ({ userId, notebookId, name, color: getHashColor(name) })),
  })

  for (const [i, note] of notebook.notes.entries()) {
    // Lists show the most recent note first: the first one to read is the most recent.
    const date = new Date(createdAt.getTime() - (order * 10 + i) * 60 * 1000)
    await addNote(tx, userId, note, { date, order: i, language, notebookId })
    if (board && note.column !== undefined) {
      await tx.noteProperty.create({
        data: {
          noteId: note.id,
          propertyId: board.propertyId,
          value: serializePropertyValue('select', board.options[note.column]),
        },
      })
    }
  }
}

type DemoAccount = { id: string; email: string; name: string; role: string }

/**
 * Creates the temporary account of a visitor, with its example notes. `tooMany`: this address started
 * several demos in the last hour, or the server already holds as many as it accepts.
 */
export async function createDemoAccount(
  language: SupportedLanguage,
): Promise<DemoAccount | 'tooMany'> {
  if (!(await rateLimitByIp('demo', DEMO_STARTS_PER_HOUR, 3600)).allowed) return 'tooMany'
  // The address can be forged behind a badly configured proxy: this one limit does not depend on it.
  if ((await prisma.user.count({ where: { demoExpiresAt: { not: null } } })) >= DEMO_MAX_ACCOUNTS) {
    console.error(`[demo] ${DEMO_MAX_ACCOUNTS} accounts are already open: new visitors are refused`)
    return 'tooMany'
  }

  const { notebooks, inbox } = await exampleNotes(language)
  const now = new Date()

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        // `.invalid` never leads to a mailbox; without a password, nobody signs in to it again.
        email: `demo-${randomBytes(8).toString('hex')}@demo.invalid`,
        name: getTranslationValue(await loadTranslations(language), 'demo.userName'),
        emailVerified: now,
        onboardingCompleted: true,
        demoExpiresAt: new Date(now.getTime() + DEMO_ACCOUNT_HOURS * HOUR_MS),
        aiSettings: { create: AI_SETTINGS },
      },
      select: { id: true, email: true, name: true, role: true },
    })
    for (const [order, notebook] of notebooks.entries())
      await addNotebook(tx, user.id, notebook, order, now, language)
    for (const [order, note] of inbox.entries())
      await addNote(tx, user.id, note, {
        date: new Date(now.getTime() - order * 60 * 1000),
        order,
        language,
      })
    await tx.noteLink.createMany({
      data: notebooks.flatMap((notebook) =>
        notebook.notes.flatMap((note) =>
          note.links.map((targetNoteId) => ({ sourceNoteId: note.id, targetNoteId })),
        ),
      ),
    })
    return { ...user, name: user.name ?? '' }
  })
}
