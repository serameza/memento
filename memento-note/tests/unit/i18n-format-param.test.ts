import { describe, expect, test } from 'vitest'
import { formatTranslationParam, interpolate } from '@/lib/i18n/format-param'

describe('translation params', () => {
  test('Persian: own digits, no thousands separator', () => {
    expect(formatTranslationParam(71, 'fa')).toBe('۷۱')
    expect(formatTranslationParam(2026, 'fa')).toBe('۲۰۲۶')
  })
  test('Persian: a Latin title is isolated, a Persian one is not', () => {
    expect(formatTranslationParam('Thermodynamique : bases', 'fa')).toBe(
      '⁨Thermodynamique : bases⁩',
    )
    expect(formatTranslationParam('یادداشت', 'fa')).toBe('یادداشت')
  })
  test('left-to-right languages are untouched', () => {
    expect(formatTranslationParam(1234, 'fr')).toBe('1234')
    expect(formatTranslationParam('Titre', 'fr')).toBe('Titre')
  })
  test('every occurrence is replaced', () => {
    expect(interpolate('{n} / {n}', { n: 3 }, 'en')).toBe('3 / 3')
  })
})
