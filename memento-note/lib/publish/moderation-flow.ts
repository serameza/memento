import {
  contentModerationService,
  sampleForModeration,
  type ModerationResult,
} from '@/lib/ai/services/content-moderation.service'
import { htmlToPlainText } from '@/lib/publish/article-text'

const MODERATION_TIMEOUT_MS = 12_000

async function moderateOnce(title: string, content: string): Promise<ModerationResult> {
  try {
    return await Promise.race([
      contentModerationService.moderate(title, content),
      new Promise<ModerationResult>((resolve) => {
        setTimeout(
          () => resolve({ verdict: 'unavailable', categories: [], reason: 'Moderation timeout' }),
          MODERATION_TIMEOUT_MS,
        )
      }),
    ])
  } catch {
    return { verdict: 'unavailable', categories: [], reason: 'Moderation unavailable' }
  }
}

/**
 * Nothing goes public unchecked: one retry, then `unavailable` (the caller refuses to publish
 * and asks to try again) instead of silently counting the page as safe.
 */
export async function moderateWithFallback(
  title: string,
  content: string,
): Promise<ModerationResult> {
  const first = await moderateOnce(title, content)
  return first.verdict === 'unavailable' ? moderateOnce(title, content) : first
}

/** The moderation service looks at ~12 000 characters per call. */
const BATCH_BUDGET = 11_000
const MAX_BATCHES = 6
const MAX_PER_NOTE = 3_000
const MIN_PER_NOTE = 120
const MAX_TITLE = 120

interface ModerationBatch {
  title: string
  text: string
}

function packBatches(chunks: string[]): string[][] {
  const batches: string[][] = [[]]
  let used = 0
  for (const chunk of chunks) {
    if (used > 0 && used + chunk.length > BATCH_BUDGET) {
      batches.push([])
      used = 0
    }
    batches[batches.length - 1].push(chunk)
    used += chunk.length + 2
  }
  return batches
}

/**
 * Everything a site would make public — name, description, every title and every note — cut into at most
 * MAX_BATCHES texts the moderation service can read whole. Each note gets its own share (sampled with
 * sampleForModeration: start, middle, end), so a long note or a late one can not hide behind the others.
 */
export function buildSiteModerationBatches(
  name: string,
  description: string,
  notes: Array<{ title: string; content: string }>,
): ModerationBatch[] {
  const plains = notes.map((n) => htmlToPlainText(n.content))
  let perNote = Math.max(
    MIN_PER_NOTE,
    Math.min(
      MAX_PER_NOTE,
      Math.floor((MAX_BATCHES * BATCH_BUDGET) / Math.max(1, notes.length)) - MAX_TITLE - 10,
    ),
  )
  let batches: string[][] = []
  for (;;) {
    const chunks: string[] = []
    if (description.trim()) chunks.push(`Description: ${description.trim()}`)
    notes.forEach((note, i) => {
      chunks.push(
        `# ${note.title.trim().slice(0, MAX_TITLE)}\n${sampleForModeration(plains[i], perNote)}`,
      )
    })
    batches = packBatches(chunks)
    if (batches.length <= MAX_BATCHES || perNote <= MIN_PER_NOTE) break
    perNote = Math.max(MIN_PER_NOTE, Math.floor(perNote * 0.75))
  }
  return batches.filter((b) => b.length > 0).map((b) => ({ title: name, text: b.join('\n\n') }))
}

type SiteModerationOutcome =
  | { verdict: 'safe' }
  | { verdict: 'flagged'; reason: string }
  | { verdict: 'blocked'; reason: string; categories: string[] }
  | { verdict: 'unavailable' }

/** Moderates every batch; the worst verdict wins, and a batch that could not be checked refuses the whole publication. */
export async function moderateSite(batches: ModerationBatch[]): Promise<SiteModerationOutcome> {
  const results = await Promise.all(batches.map((b) => moderateWithFallback(b.title, b.text)))
  if (results.some((r) => r.verdict === 'unavailable')) return { verdict: 'unavailable' }
  const blocked = results.find((r) => r.verdict === 'blocked')
  if (blocked) return { verdict: 'blocked', reason: blocked.reason, categories: blocked.categories }
  const flagged = results.find((r) => r.verdict === 'flagged')
  if (flagged) return { verdict: 'flagged', reason: flagged.reason }
  return { verdict: 'safe' }
}
