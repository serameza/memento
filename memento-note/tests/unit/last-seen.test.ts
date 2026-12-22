import { describe, expect, it } from 'vitest'
import { isSeenStale, LAST_SEEN_INTERVAL_MS } from '@/lib/auth/last-seen'

describe('isSeenStale', () => {
  const now = Date.UTC(2026, 10, 13, 12)
  it('note une visite quand il n’y en a encore aucune', () => {
    expect(isSeenStale(null, now)).toBe(true)
    expect(isSeenStale(undefined, now)).toBe(true)
  })
  it('ne réécrit pas dans l’heure', () => {
    expect(isSeenStale(new Date(now - LAST_SEEN_INTERVAL_MS + 1000), now)).toBe(false)
  })
  it('réécrit après une heure', () => {
    expect(isSeenStale(new Date(now - LAST_SEEN_INTERVAL_MS), now)).toBe(true)
  })
})
