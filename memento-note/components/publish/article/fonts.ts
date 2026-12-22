import { Fraunces } from 'next/font/google'

/**
 * Display serif of the « magazine » mood. Self-hosted by next/font (no request to Google at read time).
 * The other faces (Literata, Newsreader, Inter, Playfair) are already loaded by the root layout; their CSS
 * variables are available on <body>.
 */
export const fraunces = Fraunces({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-fraunces',
  style: ['normal', 'italic'],
  axes: ['opsz'],
  display: 'swap',
})
