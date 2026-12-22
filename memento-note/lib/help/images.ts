import path from 'node:path'
import sharp from 'sharp'

export interface HelpImage {
  src: string
  width: number
  height: number
}

const known = new Map<string, HelpImage>()

/**
 * Address and size of a screenshot, from its path in the Markdown (`../../public/help/x.webp`, so that
 * the chapters also read well on the Git server). Screenshots have two pixels per point: the `width` written
 * in the Markdown is for the Git server only.
 */
export async function helpImage(markdownPath: string): Promise<HelpImage> {
  const name = path.basename(markdownPath)
  const found = known.get(name)
  if (found) return found
  const file = path.join(process.cwd(), 'public', 'help', name)
  const { width, height } = await sharp(file).metadata()
  const image = {
    src: `/help/${name}`,
    width: Math.round(width / 2),
    height: Math.round(height / 2),
  }
  known.set(name, image)
  return image
}
