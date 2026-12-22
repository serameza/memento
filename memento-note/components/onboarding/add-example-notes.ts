/** Adds the example notes to the signed-in account. Throws when the server did not add them. */
export async function addExampleNotes(locale: string): Promise<void> {
  const res = await fetch('/api/onboarding/seed-demo-notes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ locale }),
  })
  if (!res.ok) throw new Error(`Example notes not added (${res.status})`)
}
