/**
 * The one categorical palette for data shown in colour (themes / clusters, charts of note groups).
 * Same lightness and moderate chroma (OKLCH L 0.60, C 0.095), ≥ 3:1 on Papier and on Sombre chaud
 * (WCAG 1.4.11), and no hue in the zone reserved for AI (teal). Never used alone to carry meaning:
 * a label always goes with it.
 */
export const DATA_COLORS = [
  '#b26a5e',
  '#a4763c',
  '#84853d',
  '#5a8f5c',
  '#5882b8',
  '#8474b3',
  '#a66992',
] as const
