/**
 * Font of the notes' text (Settings → Appearance → Police). The interface stays in Inter,
 * except "System", which applies the OS font everywhere.
 * No font suits every reader (Wallace et al. 2022): a short real choice.
 * Playfair Display, a display face, is no longer offered for text: it maps to Literata.
 */
export const NOTE_FONT_IDS = ['inter', 'literata', 'system', 'jetbrains', 'atkinson'] as const
export type NoteFontId = (typeof NOTE_FONT_IDS)[number]

export function normalizeNoteFont(raw: string | null | undefined): NoteFontId {
  if (raw === 'playfair') return 'literata'
  return (NOTE_FONT_IDS as readonly string[]).includes(raw ?? '') ? (raw as NoteFontId) : 'inter'
}

const FONT_CLASSES = NOTE_FONT_IDS.filter((id) => id !== 'inter').map((id) => `font-${id}`)

/** Sets the `font-<id>` class on <html> (styles in globals.css). */
export function applyNoteFontClass(root: HTMLElement, raw: string | null | undefined): void {
  const font = normalizeNoteFont(raw)
  root.classList.remove(...FONT_CLASSES, 'font-playfair')
  if (font !== 'inter') root.classList.add(`font-${font}`)
}
