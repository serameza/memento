// Emits Socket.io events from the Next.js API routes, over an internal HTTP channel to the
// separate socket-server.ts process. A failure is not fatal: clients catch up by polling.

export async function emitToSession(
  sessionId: string,
  event: string,
  data: unknown,
): Promise<void> {
  const socketUrl = process.env.SOCKET_INTERNAL_URL || 'http://localhost:3003'
  const internalKey = process.env.SOCKET_INTERNAL_KEY || ''

  try {
    await fetch(`${socketUrl}/emit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-key': internalKey,
      },
      body: JSON.stringify({ sessionId, event, data }),
      signal: AbortSignal.timeout(2000), // never hold up the API
    })
  } catch {
    // the socket channel is best-effort: the client resyncs through React Query
  }
}
