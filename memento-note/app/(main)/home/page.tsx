import { cookies } from 'next/headers'
import { getAllNotes } from '@/app/actions/notes'
import { getAISettings } from '@/app/actions/ai-settings'
import { auth } from '@/auth'
import { HomeClient } from '@/components/home-client'
import { isDashboardHomeRoute } from '@/lib/dashboard/home-route'
import { NOTES_LAYOUT_COOKIE, parseNotesLayoutMode } from '@/lib/notes-view-preference'
import prisma from '@/lib/prisma'

async function notebookView(id: string): Promise<string | null> {
  const userId = (await auth())?.user?.id
  if (!userId) return null
  const notebook = await prisma.notebook.findFirst({
    where: { id, userId },
    select: { viewMode: true },
  })
  return notebook?.viewMode ?? null
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const get = (name: string) => [params[name]].flat()[0] ?? null
  const isDashboard = isDashboardHomeRoute('/home', { get })
  const notebookId = get('notebook')

  const [initialNotes, settings, cookieStore, initialNotebookView] = await Promise.all([
    // The dashboard shows no list of notes: it loads its own summary.
    isDashboard ? null : getAllNotes(),
    getAISettings(),
    cookies(),
    notebookId ? notebookView(notebookId) : null,
  ])

  const initialLayoutMode = parseNotesLayoutMode(cookieStore.get(NOTES_LAYOUT_COOKIE)?.value)

  return (
    <HomeClient
      initialNotes={initialNotes}
      initialLayoutMode={initialLayoutMode}
      initialNotebookView={initialNotebookView}
      initialSettings={{
        showRecentNotes: settings?.showRecentNotes !== false,
        noteHistory: settings?.noteHistory === true,
        noteHistoryMode: (settings?.noteHistoryMode ?? 'manual') as 'manual' | 'auto',
        aiAssistantEnabled: settings?.paragraphRefactor !== false,
      }}
    />
  )
}
