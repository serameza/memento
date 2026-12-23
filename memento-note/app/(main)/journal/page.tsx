import { getJournal } from '@/app/actions/journal'
import { JournalView } from '@/components/journal/journal-view'
import { JOURNAL_PAGE } from '@/lib/journal/types'

export const dynamic = 'force-dynamic'

export default async function JournalPage() {
  return <JournalView initialJournal={await getJournal(JOURNAL_PAGE)} />
}
