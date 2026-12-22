/**
 * Reading and updating a saved deck (a canvas of type "slides").
 */
import { readFile } from 'fs/promises'
import path from 'path'
import { prisma } from '@/lib/prisma'
import { deckFromStored, type Deck } from './spec'
import { deckCanvasData } from './generate'

export async function loadUserDeck(
  canvasId: string,
  userId: string,
): Promise<{ deck: Deck; data: Record<string, unknown>; name: string } | null> {
  const canvas = await prisma.canvas.findFirst({ where: { id: canvasId, userId } })
  if (!canvas) return null
  let data: Record<string, unknown>
  try {
    data = JSON.parse(canvas.data)
  } catch {
    return null
  }
  if (data.type !== 'slides') return null
  const deck = deckFromStored(data.spec ?? data, canvas.name)
  return deck ? { deck, data, name: canvas.name } : null
}

const NOTES_ROOT = path.join(process.cwd(), 'data', 'uploads', 'notes')

/**
 * The user's uploaded images as data URIs, so a downloaded presentation shows them offline
 * and outside the app. Other URLs are left untouched.
 */
export async function inlineDeckImages(deck: Deck, userId: string): Promise<Deck> {
  const slides = await Promise.all(
    deck.slides.map(async (slide) => {
      if (slide.layout !== 'image') return slide
      const m = slide.image.url.match(/^\/uploads\/notes\/(.+)$/)
      if (!m) return slide
      const full = path.normalize(path.join(NOTES_ROOT, decodeURIComponent(m[1]!.split('?')[0]!)))
      if (!full.startsWith(path.join(NOTES_ROOT, userId) + path.sep)) return slide
      const ext = path.extname(full).slice(1).toLowerCase()
      const mime = ext === 'jpg' ? 'jpeg' : ext
      if (!['png', 'jpeg', 'gif', 'webp'].includes(mime)) return slide
      try {
        const data = await readFile(full)
        return {
          ...slide,
          image: { ...slide.image, url: `data:image/${mime};base64,${data.toString('base64')}` },
        }
      } catch {
        return slide
      }
    }),
  )
  return { ...deck, slides }
}

export function deckFileName(title: string, ext: string): string {
  const base = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9-_ ]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 80)
  return `${base || 'presentation'}.${ext}`
}

/**
 * Decks saved by the previous generator are shown with the current renderer (read-only: the
 * stored canvas changes only when the user picks a theme).
 */
export function withCurrentSlideRendering(
  raw: string | undefined,
  name: string,
): string | undefined {
  if (!raw) return raw
  try {
    const data = JSON.parse(raw)
    if (data?.type !== 'slides' || data.version === 2) return raw
    const deck = deckFromStored(data.spec ?? data, name)
    if (!deck) return raw
    const { html: _html, spec: _spec, ...rest } = data
    return deckCanvasData(deck, rest)
  } catch {
    return raw
  }
}
