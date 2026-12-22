'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Memory Echo connections of a note, fetched once and shared: the editor header (count on the
 * inspector button), the line under the note and the inspector itself read the same request.
 * Cached for a minute per note so opening the inspector does not query again.
 */
export type EchoConnection = {
  noteId: string
  title: string | null
  content: string
  createdAt: Date | string
  similarity: number
  daysApart: number
  notebookId?: string | null
  image?: string | null
}

type EchoResult =
  { status: 'ok'; connections: EchoConnection[] } | { status: 'consent' } | { status: 'error' }

const TTL_MS = 60_000
const cache = new Map<string, { at: number; promise: Promise<EchoResult> }>()

export function fetchEchoConnections(noteId: string, { fresh = false } = {}): Promise<EchoResult> {
  const hit = cache.get(noteId)
  // `fresh` still shares a request started a moment ago (header badge and editor ask together).
  if (hit && Date.now() - hit.at < (fresh ? 1000 : TTL_MS)) return hit.promise
  const promise = fetch(`/api/ai/echo/connections?noteId=${encodeURIComponent(noteId)}&limit=10`)
    .then(async (res): Promise<EchoResult> => {
      if (res.status === 403) return { status: 'consent' }
      if (!res.ok) return { status: 'error' }
      const data = await res.json()
      return { status: 'ok', connections: data.connections || [] }
    })
    .catch((): EchoResult => ({ status: 'error' }))
  cache.set(noteId, { at: Date.now(), promise })
  // A failed request is not kept: the next reader retries.
  void promise.then((r) => {
    if (r.status === 'error') cache.delete(noteId)
  })
  return promise
}

/** Pause after a save before asking again: one request per pause in the writing, not per keystroke. */
const AFTER_SAVE_DELAY_MS = 1500

/**
 * Connections of a note, loaded shortly after it opens (does not slow down the editor), then
 * again after each save while the note is being written (`savedVersion` changes on every save):
 * Memory Echo follows the text instead of only the version found when the note was opened.
 */
export function useEchoConnections(
  noteId: string | null | undefined,
  enabled = true,
  savedVersion?: number | null,
): EchoConnection[] | null {
  const [connections, setConnections] = useState<EchoConnection[] | null>(null)
  const firstLoad = useRef(true)

  useEffect(() => {
    setConnections(null)
    firstLoad.current = true
  }, [noteId])

  useEffect(() => {
    if (!noteId || !enabled) return
    const fresh = !firstLoad.current
    firstLoad.current = false
    let cancelled = false
    const timer = window.setTimeout(
      () => {
        void fetchEchoConnections(noteId, { fresh }).then((r) => {
          if (cancelled) return
          // A failed refresh keeps what was already shown.
          if (r.status === 'ok') setConnections(r.connections)
          else setConnections((prev) => prev ?? [])
        })
      },
      fresh ? AFTER_SAVE_DELAY_MS : 400,
    )
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [noteId, enabled, savedVersion])
  return connections
}
