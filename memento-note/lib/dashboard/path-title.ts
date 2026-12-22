const PLACEHOLDER_TITLES = new Set(['untitled', 'sans titre', '(sans titre)', '(untitled)'])

function usableTitle(title: string | null | undefined): string | null {
  const trimmed = title?.trim()
  if (!trimmed) return null
  if (PLACEHOLDER_TITLES.has(trimmed.toLowerCase())) return null
  return trimmed
}

/** Displayable title: the real one, otherwise the first excerpt of the content. */
export function pathNoteTitle(
  title: string | null | undefined,
  content?: string | null,
): string | null {
  const named = usableTitle(title)
  if (named) return named
  if (!content?.trim()) return null
  const plain = content
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!plain) return null
  return plain.length > 80 ? `${plain.slice(0, 80).trim()}…` : plain
}

/** First recent note with a title or excerpt, to avoid an "Untitled" hero. */
export function pickFocusNote<T extends { title: string | null; content: string }>(
  notes: T[],
): T | undefined {
  if (notes.length === 0) return undefined
  return notes.find((n) => pathNoteTitle(n.title, n.content)) ?? notes[0]
}
