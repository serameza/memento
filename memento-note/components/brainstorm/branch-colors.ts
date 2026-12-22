import { NOTEBOOK_HUES, hashString, type NotebookHue } from '@/lib/theme/notebook-colors'

/**
 * Brainstorm branches.
 * A session grows in waves (1 Variations, 2 Analogies, 3 Disruptions): each wave is a branch
 * with its own notebook hue. Fixed order for the first waves so three branches never share a
 * hue; anything beyond falls back to a stable hash.
 */
const WAVE_HUE_KEYS = ['clay', 'teal', 'ochre', 'indigo', 'plum', 'sage']

export function branchHue(wave: number | null | undefined): NotebookHue {
  const w = wave && wave > 0 ? wave : 1
  const key = WAVE_HUE_KEYS[w - 1]
  return (
    NOTEBOOK_HUES.find((h) => h.key === key) ??
    NOTEBOOK_HUES[hashString(`wave-${w}`) % NOTEBOOK_HUES.length]
  )
}

/** Label key of a branch (falls back to "Wave n" beyond the three named waves). */
export function branchLabel(
  wave: number | null | undefined,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const w = wave && wave > 0 ? wave : 1
  if (w <= 3) return t(`brainstorm.legendWave${w}`)
  return t('brainstorm.waveBadge', { wave: w })
}

/** Stable person colour (avatars, live cursors): white text on `solid` is ≥ 4.5:1. */
export function personHue(key: string): NotebookHue {
  return NOTEBOOK_HUES[hashString(key) % NOTEBOOK_HUES.length]
}

/**
 * An AI idea nobody has kept yet: shown as a dotted proposal with Keep (= star) / Discard (= dismiss).
 * Once starred or turned into a note, it becomes a regular card.
 */
export function isProposal(idea: {
  createdByType?: string | null
  isStarred?: boolean
  status?: string
}): boolean {
  return (idea.createdByType ?? 'ai') === 'ai' && !idea.isStarred && idea.status !== 'converted'
}
