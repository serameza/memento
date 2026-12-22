/**
 * Turns LaTeX delimiters into TipTap nodes rendered by KaTeX.
 * Apply to any AI-generated HTML before it is stored.
 */
export function preprocessMathInHtml(html: string): string {
  let result = html

  // 1. \[...\] → block math
  result = result.replace(/\\\[([\s\S]+?)\\\]/g, (_, latex) => {
    const escaped = latex.trim().replace(/"/g, '&quot;')
    return `</p><div data-type="math-equation" data-latex="${escaped}"></div><p>`
  })

  // 2. $$...$$ → block math
  result = result.replace(/\$\$([\s\S]+?)\$\$/g, (_, latex) => {
    const escaped = latex.trim().replace(/"/g, '&quot;')
    return `</p><div data-type="math-equation" data-latex="${escaped}"></div><p>`
  })

  // 3. \(...\) → inline math
  result = result.replace(/\\\(([\s\S]+?)\\\)/g, (_, latex) => {
    const escaped = latex.trim().replace(/"/g, '&quot;')
    return `<span data-type="inline-math" data-latex="${escaped}">${escaped}</span>`
  })

  // 4. $...$ → inline math (only single $ not followed by another $)
  result = result.replace(/(?<!\$)\$(?!\$)([^\n$]+?)\$(?!\$)/g, (_, latex) => {
    const escaped = latex.trim().replace(/"/g, '&quot;')
    return `<span data-type="inline-math" data-latex="${escaped}">${escaped}</span>`
  })

  // 5. Clean up empty <p></p> tags
  result = result.replace(/<p>\s*<\/p>/g, '')

  return result
}
