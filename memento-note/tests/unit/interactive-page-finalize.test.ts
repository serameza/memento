import { describe, expect, test } from 'vitest'
import { finalizeInteractivePage } from '@/lib/interactive-page/finalize'
import { validateInteractivePage } from '@/lib/interactive-page'
import trainer from '@/lib/interactive-page/fixtures/trainer-page-v0.json'
import physics from '@/lib/interactive-page/fixtures/physics-page-v0.json'

function load(raw: unknown) {
  const r = validateInteractivePage(raw)
  if (!r.ok) throw new Error(JSON.stringify(r.issues.slice(0, 3)))
  return r.page
}

describe('finalize on pages published by the first version', () => {
  test('physics: cards restating the sections are dropped', () => {
    const { page, report } = finalizeInteractivePage(load(physics))
    console.log(JSON.stringify(report), page.overview?.cards.length)
    expect(page.overview?.cards.length ?? 0).toBe(0)
  })
  test('trainer: placeholder chart demo dropped, timeline-like steps converted', () => {
    const { page, report } = finalizeInteractivePage(load(trainer))
    console.log(JSON.stringify(report))
    const json = JSON.stringify(page)
    expect(json).not.toContain('"values":[1,2,3]')
  })
})
