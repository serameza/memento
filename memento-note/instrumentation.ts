/** Runs once when the server starts, before the first request. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { sealStoredSecrets } = await import('@/lib/seal-stored-secrets')
    await sealStoredSecrets()
  }
}
