/**
 * Accent colour normalisation (Settings → Appearance).
 *
 * Any colour the user picks (8 presets or "Custom…") keeps its hue but gets the
 * lightness it needs to stay readable (WCAG 2.2):
 * - light backgrounds: darkened until 4.5:1 on Papier and its muted surfaces (text and links);
 * - dark backgrounds: lightened until 4.5:1 on Sombre chaud surfaces;
 * - text on accent buttons: white or ink, whichever contrasts more;
 * - hue pushed away from the AI colour (fixed teal) so AI content is never mistaken for the
 *   user's own colour. Backgrounds are never tinted by the accent.
 *
 * Pure functions, usable on the server (root layout) and in the browser (live accent change).
 */

type Rgb = [number, number, number]
interface Oklch {
  L: number
  C: number
  H: number
}

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

function rgbToHex(rgb: Rgb): string {
  return (
    '#' +
    rgb
      .map((v) =>
        Math.round(Math.min(1, Math.max(0, v)) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}

function rgbToOklch(rgb: Rgb): Oklch {
  const [r, g, b] = rgb.map(toLin)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { L, C: Math.hypot(A, B), H: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 }
}

function oklchToRgb({ L, C, H }: Oklch): Rgb {
  const a = C * Math.cos((H * Math.PI) / 180)
  const b = C * Math.sin((H * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(toSrgb) as Rgb
}

/** OKLCH → hex, lowering chroma until the colour fits in sRGB. */
function oklchHex({ L, C, H }: Oklch): string {
  let c = C
  for (let i = 0; i < 24; i++) {
    const rgb = oklchToRgb({ L, C: c, H })
    if (rgb.every((v) => v >= -0.001 && v <= 1.001)) return rgbToHex(rgb)
    c *= 0.85
  }
  return rgbToHex(oklchToRgb({ L, C: 0, H }))
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(toLin)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

const DEFAULT_ACCENT = '#A47148'
/** Fixed AI colour (light / dark), see --ai-accent in globals.css. */
const AI_HUE = 195
const AI_HUE_MARGIN = 40

/** Surfaces the accent is drawn on (globals.css): the binding ones for contrast. */
const LIGHT_SURFACES = ['#F2F0E9', '#E8E5DC', '#FFFFFF']
const DARK_SURFACES = ['#1C1B19', '#252320', '#2E2B27', '#000000', '#121212']
const INK = '#1A1714'

function normalizeAccent(accent: string | null | undefined): string {
  return accent && /^#[0-9a-f]{6}$/i.test(accent)
    ? accent.toLowerCase()
    : DEFAULT_ACCENT.toLowerCase()
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/** Moves lightness (darker for light mode, lighter for dark mode) until 4.5:1 on every surface. */
function readableOn(base: Oklch, surfaces: string[], direction: 1 | -1): string {
  let L = base.L
  let hex = oklchHex(base)
  const worst = (h: string) => Math.min(...surfaces.map((s) => contrastRatio(h, s)))
  for (let i = 0; i < 80 && worst(hex) < 4.5; i++) {
    L = Math.min(0.97, Math.max(0.05, L + direction * 0.01))
    hex = oklchHex({ ...base, L })
  }
  return hex
}

interface AccentColors {
  light: string
  lightForeground: string
  dark: string
  darkForeground: string
  /** True when the hue was moved away from the AI colour. */
  shiftedFromAi: boolean
}

export function accentColors(accentHex: string | null | undefined): AccentColors {
  const base = rgbToOklch(hexToRgb(normalizeAccent(accentHex)))
  let shiftedFromAi = false
  if (base.C > 0.03 && hueDistance(base.H, AI_HUE) < AI_HUE_MARGIN) {
    // Push to the nearest edge of the zone reserved for AI.
    const side = ((base.H - AI_HUE + 540) % 360) - 180 >= 0 ? 1 : -1
    base.H = (AI_HUE + side * AI_HUE_MARGIN + 360) % 360
    shiftedFromAi = true
  }
  const light = readableOn(base, LIGHT_SURFACES, -1)
  const dark = readableOn(base, DARK_SURFACES, 1)
  const onColour = (bg: string) =>
    contrastRatio('#FFFFFF', bg) >= contrastRatio(INK, bg) ? '#FFFFFF' : INK
  return {
    light,
    lightForeground: onColour(light),
    dark,
    darkForeground: onColour(dark),
    shiftedFromAi,
  }
}

/**
 * Stylesheet overriding the raw accent set inline on <html> by the theme scripts
 * (`!important` beats a non-important inline custom property).
 */
export function accentPaletteCss(accentHex: string | null | undefined): string {
  const c = accentColors(accentHex)
  return (
    `:root{--color-brand-accent:${c.light} !important;--color-brand-accent-foreground:${c.lightForeground} !important}` +
    `html.dark{--color-brand-accent:${c.dark} !important;--color-brand-accent-foreground:${c.darkForeground} !important}`
  )
}

export const ACCENT_PALETTE_STYLE_ID = 'accent-palette'

/** Browser: recompute after the user picks another accent (no reload). */
export function applyAccentPalette(accentHex: string): void {
  if (typeof document === 'undefined') return
  let el = document.getElementById(ACCENT_PALETTE_STYLE_ID) as HTMLStyleElement | null
  if (!el) {
    el = document.createElement('style')
    el.id = ACCENT_PALETTE_STYLE_ID
    document.head.appendChild(el)
  }
  el.textContent = accentPaletteCss(accentHex)
}
