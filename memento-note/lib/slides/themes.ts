/**
 * Slide themes. Few on purpose: each one is readable from the back of a room (WCAG AA on every
 * text/background pair), uses the app's fonts, and has a PowerPoint equivalent.
 */

export type SlideThemeId = 'papier' | 'craie' | 'contraste' | 'encre' | 'foret'

export interface SlideTheme {
  id: SlideThemeId
  label: { fr: string; en: string }
  hint: { fr: string; en: string }
  dark: boolean
  bg: string
  surface: string
  surfaceAlt: string
  text: string
  muted: string
  line: string
  accent: string
  /** Text on an accent fill */
  onAccent: string
  accent2: string
  /** CSS font stacks (web) */
  heading: string
  body: string
  /** PowerPoint font faces (must exist on the viewer's machine) */
  pptHeading: string
  pptBody: string
}

const WEB_SERIF = "'Literata Variable', Georgia, 'Times New Roman', serif"
const WEB_SANS = "'Inter Variable', system-ui, -apple-system, 'Segoe UI', sans-serif"

export const SLIDE_THEMES: Record<SlideThemeId, SlideTheme> = {
  papier: {
    id: 'papier',
    label: { fr: 'Papier', en: 'Paper' },
    hint: { fr: 'Clair et chaleureux, polyvalent', en: 'Warm light, all-purpose' },
    dark: false,
    bg: '#FAF8F3',
    surface: '#FFFFFF',
    surfaceAlt: '#F1ECE2',
    text: '#1F1D1A',
    muted: '#5F5950',
    line: '#E2DBCD',
    accent: '#1D6A72',
    onAccent: '#FFFFFF',
    accent2: '#B4602F',
    heading: WEB_SERIF,
    body: WEB_SANS,
    pptHeading: 'Georgia',
    pptBody: 'Calibri',
  },
  craie: {
    id: 'craie',
    label: { fr: 'Craie', en: 'Chalk' },
    hint: { fr: 'Cours et exposés', en: 'Lessons and talks' },
    dark: false,
    bg: '#F6F8FB',
    surface: '#FFFFFF',
    surfaceAlt: '#E8EEF7',
    text: '#14213D',
    muted: '#4E5A70',
    line: '#D5DEEA',
    accent: '#2B58A3',
    onAccent: '#FFFFFF',
    accent2: '#C2601E',
    heading: WEB_SANS,
    body: WEB_SANS,
    pptHeading: 'Calibri',
    pptBody: 'Calibri',
  },
  contraste: {
    id: 'contraste',
    label: { fr: 'Contraste', en: 'Contrast' },
    hint: { fr: 'Blanc pur, très lisible', en: 'Pure white, highly legible' },
    dark: false,
    bg: '#FFFFFF',
    surface: '#F4F4F4',
    surfaceAlt: '#EAEAEA',
    text: '#0B0B0B',
    muted: '#4A4A4A',
    line: '#DADADA',
    accent: '#C41E3A',
    onAccent: '#FFFFFF',
    accent2: '#0B0B0B',
    heading: WEB_SANS,
    body: WEB_SANS,
    pptHeading: 'Arial',
    pptBody: 'Arial',
  },
  encre: {
    id: 'encre',
    label: { fr: 'Encre', en: 'Ink' },
    hint: { fr: 'Sombre, pour projeter', en: 'Dark, for projectors' },
    dark: true,
    bg: '#16181D',
    surface: '#1F232A',
    surfaceAlt: '#282D36',
    text: '#EDE9E2',
    muted: '#ABA59B',
    line: '#343A45',
    accent: '#E2AE5C',
    onAccent: '#16181D',
    accent2: '#7DB8BF',
    heading: WEB_SERIF,
    body: WEB_SANS,
    pptHeading: 'Georgia',
    pptBody: 'Calibri',
  },
  foret: {
    id: 'foret',
    label: { fr: 'Forêt', en: 'Forest' },
    hint: { fr: 'Sombre et calme', en: 'Dark and calm' },
    dark: true,
    bg: '#112019',
    surface: '#182B23',
    surfaceAlt: '#1F372D',
    text: '#EAF2EC',
    muted: '#A3BAAE',
    line: '#2B473B',
    accent: '#9DD08C',
    onAccent: '#112019',
    accent2: '#E6C36B',
    heading: WEB_SERIF,
    body: WEB_SANS,
    pptHeading: 'Georgia',
    pptBody: 'Calibri',
  },
}

export const SLIDE_THEME_IDS = Object.keys(SLIDE_THEMES) as SlideThemeId[]

/** Old theme names (previous generator, stored on agents and canvases) → current theme. */
const LEGACY_THEMES: Record<string, SlideThemeId> = {
  'architectural-saas': 'papier',
  'paper-studio': 'papier',
  'sunlit-gallery': 'papier',
  'editorial-ink': 'contraste',
  'clinical-precision': 'craie',
  'coastal-morning': 'craie',
  'midnight-cathedral': 'encre',
  'aurora-borealis': 'encre',
  'tokyo-neon': 'encre',
  'venture-pitch': 'encre',
  'steel-glass': 'encre',
  'cyberpunk-terminal': 'encre',
  'forest-floor': 'foret',
  // Palettes of the former PowerPoint tool and agent form
  keynote: 'encre',
  galaxy: 'encre',
  'stage-dark': 'encre',
  'tech-night': 'encre',
  'luxury-mystery': 'encre',
  'vibrant-orange-mint': 'encre',
  'platinum-white-gold': 'contraste',
  'business-authority': 'contraste',
  'minimal-silk': 'contraste',
  'modern-wellness': 'craie',
  'vibrant-tech': 'craie',
  'education-charts': 'craie',
  'pure-tech-blue': 'craie',
  'coastal-coral': 'craie',
  'nature-outdoors': 'foret',
  'forest-eco': 'foret',
  'vintage-academic': 'papier',
  'soft-creative': 'papier',
  bohemian: 'papier',
  'craft-artisan': 'papier',
  'elegant-fashion': 'papier',
  'art-food': 'papier',
  'architectural-mono': 'papier',
}

export function resolveSlideTheme(name?: string | null): SlideThemeId | null {
  if (!name) return null
  const key = name
    .toLowerCase()
    .trim()
    .replace(/&/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
  if (key in SLIDE_THEMES) return key as SlideThemeId
  return LEGACY_THEMES[key] ?? null
}
