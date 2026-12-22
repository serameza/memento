import { getNotebookHue, INBOX_HUE, type NotebookHue } from '@/lib/theme/notebook-colors'

type TrailNotebook = {
  id: string
  name: string
  color?: string | null
  parentId?: string | null
}

/** Ancestors of a notebook, root first, the notebook itself last (empty for the inbox). */
export function notebookTrail(
  notebooks: TrailNotebook[],
  notebookId: string | null | undefined,
): TrailNotebook[] {
  if (!notebookId) return []
  const byId = new Map(notebooks.map((nb) => [nb.id, nb]))
  const trail: TrailNotebook[] = []
  let current = byId.get(notebookId)
  // Guard against a malformed tree (cycle): never walk more than the list.
  while (current && trail.length <= notebooks.length) {
    trail.unshift(current)
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  return trail
}

/**
 * Hue of a note's notebook. Sub-notebooks carry the colour of their root, like the sidebar dot.
 * No notebook (inbox) or an unknown one: the neutral inbox hue.
 */
export function notebookHueFor(
  notebooks: TrailNotebook[],
  notebookId: string | null | undefined,
): NotebookHue {
  const root = notebookTrail(notebooks, notebookId)[0]
  return root ? getNotebookHue(root) : INBOX_HUE
}
