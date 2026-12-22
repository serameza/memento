import { getArchivedNotes } from '@/app/actions/notes'
import { ArchiveClient } from '@/components/archive-client'

export const dynamic = 'force-dynamic'

export default async function ArchivePage() {
  const notes = await getArchivedNotes()

  return (
    <div className="@container/canvas flex min-h-full flex-col bg-background">
      <ArchiveClient notes={notes} />
    </div>
  )
}
