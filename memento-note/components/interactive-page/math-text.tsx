'use client'

import { useMemo, type ElementType } from 'react'
import 'katex/dist/katex.min.css'
import {
  hasMath,
  mathTextToHtml,
  hasNakedLatex,
  stripLineMarkdown,
} from '@/lib/interactive-page/math-text'

/**
 * A one-line text field that may contain $…$ (titles, captions, labels, table cells…).
 * Plain text stays plain text (no markup injected); math is rendered with KaTeX.
 */
export function MathText({
  text,
  as: Tag = 'span',
  className,
}: {
  text: string
  as?: ElementType
  className?: string
}) {
  const clean = useMemo(() => stripLineMarkdown(text), [text])
  const needsHtml = useMemo(() => hasMath(clean) || hasNakedLatex(clean), [clean])
  const html = useMemo(() => (needsHtml ? mathTextToHtml(clean) : ''), [needsHtml, clean])
  if (!needsHtml) return <Tag className={className}>{clean}</Tag>
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />
}
