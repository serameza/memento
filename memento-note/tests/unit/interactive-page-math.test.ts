import { describe, expect, test } from 'vitest'
import {
  fixDecimalComma,
  hasMath,
  hasNakedLatex,
  latexToPlain,
  mathTextToHtml,
  plainText,
  protectMath,
  splitMath,
} from '@/lib/interactive-page/math-text'

describe('math in text fields', () => {
  test('the examples of the bug report render as math, no raw LaTeX left', () => {
    const t = 'Calcul de la tension pour $R = 100\\,\\Omega$ et $I = 0{,}2\\,A$'
    const html = mathTextToHtml(t)
    expect(html).toContain('class="katex"')
    expect(
      html
        .replace(
          /<span class="katex-mathml">.*?<\/span><span class="katex-html"/g,
          '<span class="katex-html"',
        )
        .replace(/<[^>]+>/g, ''),
    ).not.toContain('\\Omega')
    expect(plainText(t)).toBe('Calcul de la tension pour R = 100\u202fΩ et I = 0,2\u202fA')
  })
  test('French decimal comma stays tight inside math', () => {
    expect(fixDecimalComma('I = 0,2')).toBe('I = 0{,}2')
    expect(fixDecimalComma('f(1, 2)')).toBe('f(1, 2)')
    expect(mathTextToHtml('$I = 0,2$')).not.toMatch(
      /0<\/span><span[^>]*>,<\/span><span class="mspace"/,
    )
  })
  test('\\(…\\) and $$…$$ are accepted', () => {
    expect(splitMath('a \\(x^2\\) b $$y$$')).toEqual([
      { type: 'text', value: 'a ' },
      { type: 'math', value: 'x^2' },
      { type: 'text', value: ' b ' },
      { type: 'math', value: 'y' },
    ])
  })
  test('money is not math', () => {
    expect(hasMath('Il coûte 5 $ ou 10 $ selon le cas')).toBe(false)
  })
  test('LaTeX without dollars is flattened, never shown raw', () => {
    expect(hasNakedLatex('I = P/U \\approx 8{,}7\\,A')).toBe(true)
    expect(plainText('I = P/U \\approx 8{,}7\\,A')).toBe('I = P/U ≈ 8,7\u202fA')
    expect(mathTextToHtml('R = 100\\,\\Omega')).not.toContain('\\')
  })
  test('latexToPlain', () => {
    expect(latexToPlain('\\frac{U}{I}')).toBe('U/I')
    expect(latexToPlain('R_1 + R^2')).toBe('R₁ + R²')
    expect(latexToPlain('\\text{SMS de rappel}')).toBe('SMS de rappel')
  })
  test('protectMath puts rendered math back after markdown', () => {
    const { text, restore } = protectMath('Soit $x_1$ et **gras**')
    expect(text).toContain('%%MATH0%%')
    expect(restore(text)).toContain('katex')
  })
})

import { stripLineMarkdown } from '@/lib/interactive-page/math-text'
describe('stripLineMarkdown', () => {
  test('quote markers and bold are dropped, words and math kept', () => {
    expect(stripLineMarkdown('> « On retient ce qu’on revoit. »\n> — Marie')).toBe(
      '« On retient ce qu’on revoit. » — Marie',
    )
    expect(stripLineMarkdown('**40 %** des stagiaires, $U = R \\times I$')).toBe(
      '40 % des stagiaires, $U = R \\times I$',
    )
    expect(stripLineMarkdown('## Titre')).toBe('Titre')
  })
})
