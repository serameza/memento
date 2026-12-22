/**
 * Notebook identity colours.
 * Each notebook has one hue, repeated everywhere it appears: sidebar dot, notebook tile,
 * banner, generated covers. Hues share chroma and lightness so none shouts.
 *
 * `Notebook.color` may hold a palette key (preferred), a hex value (legacy) or nothing:
 * without a usable value, the hue is derived from the notebook id, so it stays stable.
 */

export type NotebookHue = {
  key: string
  /** Main fill (dot, tile, shapes). White text on it is ≥ 4.5:1. */
  solid: string
  /** Pale ground of covers and banners (light themes). */
  soft: string
  /** Mid tone for secondary shapes. */
  mid: string
  /** Dark tone for lines and text on `soft`. */
  deep: string
  /** Ground of covers in dark themes. */
  softDark: string
}

export const NOTEBOOK_HUES: NotebookHue[] = [
  {
    key: 'clay',
    solid: '#A65D41',
    soft: '#EBD7CC',
    mid: '#C98A70',
    deep: '#7E4330',
    softDark: '#3A2A23',
  },
  {
    key: 'indigo',
    solid: '#4F6A9A',
    soft: '#DCE2EE',
    mid: '#8597BE',
    deep: '#38507A',
    softDark: '#252C3A',
  },
  {
    key: 'sage',
    solid: '#557650',
    soft: '#DDE6D8',
    mid: '#93AE8D',
    deep: '#3E5A3A',
    softDark: '#253024',
  },
  {
    key: 'ochre',
    solid: '#8C6D27',
    soft: '#EFE3C8',
    mid: '#C2A35E',
    deep: '#6B521A',
    softDark: '#35301F',
  },
  {
    key: 'plum',
    solid: '#80546F',
    soft: '#EADCE4',
    mid: '#B08DA2',
    deep: '#5F3C52',
    softDark: '#33252E',
  },
  {
    key: 'teal',
    solid: '#2C6A66',
    soft: '#D7E8E5',
    mid: '#78A9A4',
    deep: '#1F4F4C',
    softDark: '#1F2F2D',
  },
  {
    key: 'slate',
    solid: '#5C6670',
    soft: '#E1E4E7',
    mid: '#9AA3AC',
    deep: '#414A53',
    softDark: '#2A2E33',
  },
]

const BY_KEY = new Map(NOTEBOOK_HUES.map((h) => [h.key, h]))

/** Small, stable string hash (FNV-1a). */
export function hashString(value: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Nearest palette hue for a legacy hex colour. */
function nearestHue(hex: string): NotebookHue | null {
  const rgb = hexToRgb(hex)
  if (!rgb) return null
  let best: NotebookHue | null = null
  let bestDist = Infinity
  for (const hue of NOTEBOOK_HUES) {
    const c = hexToRgb(hue.solid)!
    const d = (c[0] - rgb[0]) ** 2 + (c[1] - rgb[1]) ** 2 + (c[2] - rgb[2]) ** 2
    if (d < bestDist) {
      bestDist = d
      best = hue
    }
  }
  return best
}

export function getNotebookHue(
  notebook: { id: string; color?: string | null } | null | undefined,
): NotebookHue {
  if (!notebook) return BY_KEY.get('slate')!
  const raw = notebook.color?.trim()
  if (raw) {
    const byKey = BY_KEY.get(raw)
    if (byKey) return byKey
    const near = nearestHue(raw)
    if (near) return near
  }
  return NOTEBOOK_HUES[hashString(notebook.id) % NOTEBOOK_HUES.length]
}

/** Hue for an item that has no notebook (inbox): neutral. */
export const INBOX_HUE: NotebookHue = BY_KEY.get('slate')!
