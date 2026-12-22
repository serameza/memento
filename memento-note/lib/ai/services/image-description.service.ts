import { generateText } from 'ai'
import { readFile } from 'fs/promises'
import path from 'path'
import { getChatProvider } from '../factory'
import { getSystemConfig } from '@/lib/config'
import { resolveOwnedUploadPath } from '@/lib/image-cleanup'
import { safeFetch } from '@/lib/ssrf-guard'
import { extractJson } from '@/lib/ai/json-output'
import { cleanAITextResponse } from '@/lib/ai/utils/clean-ai-response'

const MAX_IMAGES = 8

interface ImageDescriptionResult {
  descriptions: Array<{
    index: number
    description: string
  }>
  suggestions?: Array<{
    title: string
    confidence: number
    reasoning?: string
  }>
  combinedSummary?: string
}

const IMAGE_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
}

async function resolveImageAsBase64(imageUrl: string, ownerUserId: string): Promise<string | null> {
  if (imageUrl.startsWith('/uploads/')) {
    // Local upload: only the caller's own files, never outside the uploads root.
    const mime = IMAGE_MIME[path.extname(imageUrl.split(/[?#]/)[0]).toLowerCase()]
    if (!mime) return null
    try {
      const filePath = await resolveOwnedUploadPath(imageUrl, ownerUserId)
      if (!filePath) return null
      const buffer = await readFile(filePath)
      return `data:${mime};base64,${buffer.toString('base64')}`
    } catch {
      return null
    }
  }

  // Remote URL — public hosts only
  try {
    const res = await safeFetch(imageUrl)
    if (!res.ok) return null
    const contentType = res.headers.get('content-type') || ''
    if (!contentType.startsWith('image/')) return null
    const arrayBuffer = await res.arrayBuffer()
    const base64 = Buffer.from(arrayBuffer).toString('base64')
    return `data:${contentType};base64,${base64}`
  } catch {
    return null
  }
}

export async function describeImages(
  imageUrls: string[],
  mode: 'description' | 'title',
  language: string = 'en',
  ownerUserId: string,
): Promise<ImageDescriptionResult> {
  const config = await getSystemConfig()
  const model = getChatProvider(config).getModel()

  const isTitleMode = mode === 'title'
  const langMap: Record<string, string> = {
    fr: 'French',
    en: 'English',
    fa: 'Persian',
    ar: 'Arabic',
    es: 'Spanish',
    de: 'German',
    it: 'Italian',
    pt: 'Portuguese',
    ru: 'Russian',
    zh: 'Chinese',
    ja: 'Japanese',
    ko: 'Korean',
    hi: 'Hindi',
    nl: 'Dutch',
    pl: 'Polish',
  }
  const langName = langMap[language] || 'English'

  const resolved = await Promise.all(
    imageUrls.slice(0, MAX_IMAGES * 2).map((url) => resolveImageAsBase64(url, ownerUserId)),
  )
  const imageDataUrls = resolved.filter((d): d is string => d !== null)

  if (imageDataUrls.length === 0) {
    throw new Error('Could not load any of the provided images. Please check the image URLs.')
  }

  const buildImageContent = (dataUrl: string) => ({
    type: 'image' as const,
    image: dataUrl,
  })

  if (isTitleMode) {
    const prompt =
      imageUrls.length === 1
        ? `Look carefully at this image and identify every concrete detail you can see: objects, people, animals, text, logos, colors, location/setting, actions, weather, time of day, style (photo/illustration/diagram), and any notable elements.

Then generate 3 specific, descriptive titles (3-7 words each) in ${langName}. Each title must mention concrete elements actually visible in the image — do NOT use generic or abstract words like "beautiful scene", "interesting image", "visual content". Be precise and factual.

Good example: "Red bicycle parked near a brick café wall"
Bad example: "Beautiful urban scenery"

Respond ONLY with a JSON array: [{"title": "title1", "confidence": 0.95}, {"title": "title2", "confidence": 0.85}, {"title": "title3", "confidence": 0.75}]`
        : `Look carefully at these images and identify every concrete detail visible: objects, people, animals, text, logos, colors, locations, actions, weather, styles, and any notable elements across all images.

Then generate 3 specific, descriptive titles (3-7 words each) in ${langName} that capture what these images collectively show. Each title must mention concrete elements actually visible — do NOT use generic or abstract words like "beautiful scenes", "collection of images". Be precise and factual.

Good example: "Red bicycle and brick café on a sunny street"
Bad example: "Beautiful urban scenery collection"

Respond ONLY with a JSON array: [{"title": "title1", "confidence": 0.95}, {"title": "title2", "confidence": 0.85}, {"title": "title3", "confidence": 0.75}]`

    const content: any[] = [{ type: 'text', text: prompt }]
    for (const dataUrl of imageDataUrls) {
      content.push(buildImageContent(dataUrl))
    }

    let text: string
    try {
      const result = await generateText({
        model,
        messages: [{ role: 'user', content }],
      })
      text = result.text
    } catch (e: any) {
      if (
        e.message?.includes('image_url') ||
        e.message?.includes('image') ||
        e.message?.includes('vision') ||
        e.message?.includes('multimodal')
      ) {
        throw new Error(
          'Your AI model does not support image analysis. Please switch to a vision-capable model (e.g., gpt-4o, claude-3.5-sonnet, gemini-2.0-flash).',
        )
      }
      throw e
    }

    // Parse JSON response
    const jsonMatch = text.match(/\[[\s\S]*\]/)
    const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : []

    const suggestions = parsed
      .map((t: any) => ({
        title: t.title?.trim().replace(/^["']|["']$/g, '') || '',
        confidence: Math.round((t.confidence || 0.5) * 100),
        reasoning: undefined,
      }))
      .filter((s: any) => s.title)

    return {
      descriptions: [],
      suggestions,
    }
  }

  // Descriptions: one call for all images (at most MAX_IMAGES), written to be useful in a note:
  // what the image shows, the text and formulas in it, and how to read a diagram or chart.
  const images = resolved
    .map((dataUrl, index) => ({ dataUrl, index }))
    .filter((img): img is { dataUrl: string; index: number } => img.dataUrl !== null)
    .slice(0, MAX_IMAGES)
  const many = images.length > 1
  const instructions = `Describe ${many ? `each of these ${images.length} images` : 'this image'} for someone's notes, in ${langName}.
For each image:
- say what it is (photo, diagram, chart, screenshot, handwritten page, slide…) and what it shows, concretely;
- transcribe any readable text or formula (formulas in LaTeX between $…$);
- for a diagram or chart: explain how to read it (parts, axes, trend, conclusion).
Be factual: describe only what is visible. 40 to 120 words per image.
${
  many
    ? `Then write a one-sentence summary of what the images show together.
Reply with JSON only: {"images":[{"n":1,"description":"…"}],"summary":"…"}`
    : 'Reply with the description only.'
}`
  const content: any[] = [{ type: 'text', text: instructions }]
  images.forEach((img, i) => {
    if (many) content.push({ type: 'text', text: `Image ${i + 1}:` })
    content.push(buildImageContent(img.dataUrl))
  })

  let text: string
  try {
    text = (await generateText({ model, messages: [{ role: 'user', content }], temperature: 0.2 }))
      .text
  } catch (e: any) {
    if (/image_url|image|vision|multimodal/i.test(e.message || '')) {
      throw new Error(
        'Your AI model does not support image analysis. Please switch to a vision-capable model (e.g., gpt-4o, claude-3.5-sonnet, gemini-2.0-flash).',
      )
    }
    throw e
  }

  if (!many) {
    return {
      descriptions: [{ index: images[0]!.index, description: cleanAITextResponse(text).trim() }],
    }
  }
  const parsed = extractJson(text) as {
    images?: Array<{ n?: number; description?: string }>
    summary?: string
  } | null
  const descriptions = (parsed?.images ?? [])
    .map((d, i) => {
      const pos = typeof d.n === 'number' ? d.n - 1 : i
      return images[pos] && d.description
        ? { index: images[pos]!.index, description: String(d.description).trim() }
        : null
    })
    .filter((d): d is { index: number; description: string } => d !== null)
  if (!descriptions.length) {
    // The model ignored the JSON format: keep its text as one description.
    return {
      descriptions: [{ index: images[0]!.index, description: cleanAITextResponse(text).trim() }],
    }
  }
  return {
    descriptions,
    combinedSummary: typeof parsed?.summary === 'string' ? parsed.summary.trim() : undefined,
  }
}
