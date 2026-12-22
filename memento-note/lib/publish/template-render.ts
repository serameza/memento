import { createHash } from 'crypto'

/** Fingerprint of the note's content at publication time: the page is « out of date » when the note no longer matches it. */
export function computePublishedSourceHash(content: string): string {
  return createHash('sha256')
    .update(content || '')
    .digest('hex')
    .slice(0, 16)
}
