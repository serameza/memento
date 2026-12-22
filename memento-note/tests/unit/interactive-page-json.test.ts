import { describe, expect, test } from 'vitest'
import { repairJsonBackslashes } from '@/lib/ai/services/interactive-page-llm.service'

describe('repairJsonBackslashes', () => {
  test('keeps LaTeX commands that JSON would turn into control characters', () => {
    const raw = '{"md":"Pour $R = 100\\times 2$ et $\\frac{a}{b}$ avec \\Omega\\ncontinue"}'
    const parsed = JSON.parse(repairJsonBackslashes(raw))
    expect(parsed.md).toContain('\\times')
    expect(parsed.md).toContain('\\frac{a}{b}')
    expect(parsed.md).toContain('\\Omega')
    // a real newline escape stays a newline
    expect(parsed.md).toContain('\ncontinue')
  })
  test('does not double what is already doubled', () => {
    const raw = '{"md":"$\\\\times$"}'
    expect(JSON.parse(repairJsonBackslashes(raw)).md).toBe('$\\times$')
  })
})
