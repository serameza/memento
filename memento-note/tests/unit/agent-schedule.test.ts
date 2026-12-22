import { describe, it, expect, vi, afterEach } from 'vitest'
import { calculateNextRun } from '@/lib/agents/schedule'

afterEach(() => vi.useRealTimers())

describe('calculateNextRun', () => {
  it('daily 09:00 Europe/Paris in winter is 08:00 UTC', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-12T06:00:00Z'))
    expect(
      calculateNextRun({
        frequency: 'daily',
        scheduledTime: '09:00',
        timezone: 'Europe/Paris',
      })?.toISOString(),
    ).toBe('2026-11-12T08:00:00.000Z')
  })

  it('an agent saved without timezone runs at the French time, not UTC', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-12T06:00:00Z'))
    expect(
      calculateNextRun({
        frequency: 'daily',
        scheduledTime: '09:00',
        timezone: null,
      })?.toISOString(),
    ).toBe('2026-11-12T08:00:00.000Z')
  })

  it('past time today moves to tomorrow (summer offset)', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-01T10:00:00Z'))
    expect(
      calculateNextRun({
        frequency: 'daily',
        scheduledTime: '09:00',
        timezone: 'Europe/Paris',
      })?.toISOString(),
    ).toBe('2026-07-02T07:00:00.000Z')
  })

  it('weekly Monday 08:30', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-12T06:00:00Z')) // Thursday
    expect(
      calculateNextRun({
        frequency: 'weekly',
        scheduledTime: '08:30',
        scheduledDay: 0,
        timezone: 'Europe/Paris',
      })?.toISOString(),
    ).toBe('2026-11-16T07:30:00.000Z')
  })
})
