/**
 * Groups the notes of one notebook by the first segment of their title:
 * "Alex Martin · Session 1", "Alex Martin · Session 2" → group "Alex Martin" holding
 * "Session 1" and "Session 2". Pure: no React, no storage.
 */

/** Separators between segments of a title. Always surrounded by whitespace ("A-B" is not split). */
const SEPARATOR = /\s+(?:·|—|–|-|:|\|)\s+/u

export type GroupableNote = { id: string; title: string }

/** A note that is not part of any group. */
export type LeafEntry<T extends GroupableNote> = { kind: 'note'; note: T }

/** A member of a group: the note and its title without the shared prefix. */
type GroupMember<T extends GroupableNote> = { note: T; childTitle: string }

export type GroupEntry<T extends GroupableNote> = {
  kind: 'group'
  /** Stable key of the group inside its notebook (normalised prefix). */
  key: string
  /** Most common original spelling of the prefix. */
  label: string
  members: GroupMember<T>[]
}

export type TreeEntry<T extends GroupableNote> = LeafEntry<T> | GroupEntry<T>

/** Splits a title at its first separator. Null when there is no separator or one side is empty. */
export function splitTitle(title: string): { head: string; rest: string } | null {
  const m = SEPARATOR.exec(title.trim())
  if (!m) return null
  const trimmed = title.trim()
  const head = trimmed.slice(0, m.index).trim()
  const rest = trimmed.slice(m.index + m[0].length).trim()
  if (!head || !rest) return null
  return { head, rest }
}

/** Case, accent, spacing and Arabic-script variant insensitive form of a prefix. */
export function normalizePrefix(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[‌‎‏]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Entries of a notebook's note list, in the order of `notes`. A group appears where its first
 * member would; its members keep the incoming order. Prefixes shared by a single note stay plain
 * rows. One level only: a child title is never split again.
 */
export function groupNotesByPrefix<T extends GroupableNote>(notes: readonly T[]): TreeEntry<T>[] {
  const parsed = notes.map((note) => {
    const split = splitTitle(note.title)
    return { note, split, key: split ? normalizePrefix(split.head) : null }
  })

  const buckets = new Map<
    string,
    { index: number; spellings: Map<string, number>; members: GroupMember<T>[] }
  >()
  for (const [i, p] of parsed.entries()) {
    if (!p.split || !p.key) continue
    let bucket = buckets.get(p.key)
    if (!bucket) {
      bucket = { index: i, spellings: new Map(), members: [] }
      buckets.set(p.key, bucket)
    }
    const spelling = p.split.head.replace(/\s+/g, ' ')
    bucket.spellings.set(spelling, (bucket.spellings.get(spelling) ?? 0) + 1)
    bucket.members.push({ note: p.note, childTitle: p.split.rest })
  }

  const out: TreeEntry<T>[] = []
  for (const p of parsed) {
    const bucket = p.key ? buckets.get(p.key) : undefined
    if (!bucket || bucket.members.length < 2) {
      out.push({ kind: 'note', note: p.note })
      continue
    }
    if (bucket.members[0].note !== p.note) continue // placed with its first member
    let label = ''
    let best = 0
    for (const [spelling, n] of bucket.spellings) {
      if (n > best) {
        best = n
        label = spelling
      }
    }
    out.push({ kind: 'group', key: p.key as string, label, members: bucket.members })
  }
  return out
}

/** Number of notes held by entries. */
export function countEntryNotes<T extends GroupableNote>(entries: readonly TreeEntry<T>[]): number {
  let n = 0
  for (const e of entries) n += e.kind === 'group' ? e.members.length : 1
  return n
}
