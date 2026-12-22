import { describe, expect, it } from 'vitest'
import { TRASH_PURGE_START, trashPurgeCutoff } from '@/lib/notes/trash-purge'

describe('trashPurgeCutoff', () => {
  it('n’efface rien pendant les 30 jours qui suivent la mise en service', () => {
    expect(trashPurgeCutoff(TRASH_PURGE_START)).toBeNull()
    expect(trashPurgeCutoff(new Date('2026-12-12T23:00:00Z'))).toBeNull()
  })
  it('efface ensuite ce qui a plus de 30 jours dans la corbeille', () => {
    expect(trashPurgeCutoff(new Date('2026-12-20T12:00:00Z'))?.toISOString()).toBe(
      '2026-11-20T12:00:00.000Z',
    )
  })
})
