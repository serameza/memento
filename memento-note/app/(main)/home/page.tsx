import { cookies } from 'next/headers'
import { getAllNotes } from '@/app/actions/notes'
import { getAISettings } from '@/app/actions/ai-settings'
import { HomeClient } from '@/components/home-client'
import { isDashboardHomeRoute } from '@/lib/dashboard/home-route'
import { NOTES_LAYOUT_COOKIE, parseNotesLayoutMode } from '@/lib/notes-view-preference'

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const isDashboard = isDashboardHomeRoute('/home', {
    get: (name) => [params[name]].flat()[0] ?? null,
  })

  const [initialNotes, settings, cookieStore] = await Promise.all([
    // The dashboard shows no list of notes: it loads its own summary.
    isDashboard ? null : getAllNotes(),
    getAISettings(),
    cookies(),
  ])

  const initialLayoutMode = parseNotesLayoutMode(cookieStore.get(NOTES_LAYOUT_COOKIE)?.value)

  return (
    <HomeClient
      initialNotes={initialNotes}
      initialLayoutMode={initialLayoutMode}
      initialSettings={{
        showRecentNotes: settings?.showRecentNotes !== false,
        noteHistory: settings?.noteHistory === true,
        noteHistoryMode: (settings?.noteHistoryMode ?? 'manual') as 'manual' | 'auto',
        aiAssistantEnabled: settings?.paragraphRefactor !== false,
      }}
    />
  )
}
