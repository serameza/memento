import { redirect } from 'next/navigation'

/**
 * Permanent, shareable address of a note: /n/<id> or /n/<id>-<slug> (the slug is optional and
 * only for readability). Opens the note in the editor; access is checked there as usual.
 */
export default async function NotePermalinkPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params
  const id = ref.match(/^[a-z0-9]+/i)?.[0]
  redirect(id ? `/home?openNote=${encodeURIComponent(id)}` : '/home')
}
