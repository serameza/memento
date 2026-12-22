import path from 'path'
import * as cheerio from 'cheerio'
import { markdownToHtml } from '@/lib/markdown-to-html'
import { ASSET_PLACEHOLDER_PREFIX, type ImportedAsset, type ImportedNote } from './types'

/** Notion appends a 32-hex id to exported file and folder names ("Projet a1b2…"). */
export function stripNotionId(name: string): string {
  return name.replace(/\s+[0-9a-f]{32}$/i, '').trim()
}

/** GFM task lists (`<li><input type="checkbox">`) → the editor's task list markup. */
function toEditorTaskLists(html: string): string {
  if (!html.includes('type="checkbox"')) return html
  const $ = cheerio.load(html, null, false)
  $('ul').each((_, ul) => {
    const items = $(ul).children('li')
    if (
      items.length === 0 ||
      items.toArray().some((li) => $(li).children('input[type=checkbox]').length === 0)
    )
      return
    $(ul).attr('data-type', 'taskList')
    items.each((_, li) => {
      const box = $(li).children('input[type=checkbox]').first()
      $(li)
        .attr('data-type', 'taskItem')
        .attr('data-checked', box.is('[checked]') ? 'true' : 'false')
      box.remove()
      $(li).html(`<p>${($(li).html() || '').trim()}</p>`)
    })
  })
  return $.html()
}

/* ------------------------------------------------------------------ */
/* Page properties (Notion "Key: value" block under the title, YAML front matter)         */
/* ------------------------------------------------------------------ */

const MONTHS: Record<string, number> = {}
;[
  ['january', 'jan'],
  ['february', 'feb'],
  ['march', 'mar'],
  ['april', 'apr'],
  ['may'],
  ['june', 'jun'],
  ['july', 'jul'],
  ['august', 'aug'],
  ['september', 'sep', 'sept'],
  ['october', 'oct'],
  ['november', 'nov'],
  ['december', 'dec'],
].forEach((names, i) => names.forEach((n) => (MONTHS[n] = i + 1)))
;[
  ['janvier', 'janv'],
  ['fevrier', 'fevr', 'fev'],
  ['mars'],
  ['avril', 'avr'],
  ['mai'],
  ['juin'],
  ['juillet', 'juil'],
  ['aout'],
  ['septembre', 'sept'],
  ['octobre'],
  ['novembre'],
  ['decembre'],
].forEach((names, i) => names.forEach((n) => (MONTHS[n] = i + 1)))

const TIME = '(?:(?:,| at| a)? (\\d{1,2})[:h](\\d{2})(?::(\\d{2}))?(?: ?([ap]m))?)?'
const RE_ISO = new RegExp(
  '^(\\d{4})[-/](\\d{1,2})[-/](\\d{1,2})(?:[t ](\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?:\\.\\d+)? ?(z|[+-]\\d{2}:?\\d{2})?)?$',
)
const RE_MONTH_FIRST = new RegExp(
  `^(?:[a-z]+,? )?([a-z]+)\\.? (\\d{1,2})(?:st|nd|rd|th)?,? (\\d{4})${TIME}$`,
)
const RE_DAY_FIRST = new RegExp(
  `^(?:[a-z]+,? )?(\\d{1,2})(?:er|st|nd|rd|th)? (?:of )?([a-z]+)\\.?,? (\\d{4})${TIME}$`,
)
const RE_NUMERIC = new RegExp(`^(\\d{1,2})[/.](\\d{1,2})[/.](\\d{4})${TIME}$`)

function buildDate(
  y: number,
  mo: number,
  d: number,
  h = 0,
  mi = 0,
  s = 0,
  ampm?: string,
  offsetMin?: number,
): Date | undefined {
  if (ampm) {
    if (h < 1 || h > 12) return undefined
    h = (h % 12) + (ampm === 'pm' ? 12 : 0)
  }
  if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59)
    return undefined
  const date = new Date(y, mo - 1, d, h, mi, s)
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d)
    return undefined
  if (offsetMin !== undefined)
    return new Date(Date.UTC(y, mo - 1, d, h, mi, s) - offsetMin * 60_000)
  return Number.isNaN(date.getTime()) ? undefined : date
}

/**
 * Lenient date parser for exported property values: ISO, "May 1, 2024 3:10 PM", "1 mai 2024 15:10",
 * "01/05/2024". Times without a zone are read as server-local time. Returns undefined, never an Invalid Date.
 */
function parseLooseDate(input: string): Date | undefined {
  const text = input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ') // "(GMT+2)"
    .split(/\s*(?:→|->|–|—)\s*/)[0] // Notion date ranges: keep the start
    .replace(/@/g, ' ')
    .replace(/\b([ap])\.m\.?/g, '$1m')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return undefined
  const n = (v: string | undefined) => (v === undefined ? undefined : Number(v))

  let m = text.match(RE_ISO)
  if (m) {
    let offset: number | undefined
    if (m[7]) {
      if (m[7] === 'z') offset = 0
      else {
        const digits = m[7].replace(':', '')
        offset =
          (digits[0] === '-' ? -1 : 1) *
          (Number(digits.slice(1, 3)) * 60 + Number(digits.slice(3, 5)))
      }
    }
    return buildDate(+m[1], +m[2], +m[3], n(m[4]), n(m[5]), n(m[6]), undefined, offset)
  }
  m = text.match(RE_MONTH_FIRST)
  if (m && MONTHS[m[1]])
    return buildDate(+m[3], MONTHS[m[1]], +m[2], n(m[4]), n(m[5]), n(m[6]), m[7])
  m = text.match(RE_DAY_FIRST)
  if (m && MONTHS[m[2]])
    return buildDate(+m[3], MONTHS[m[2]], +m[1], n(m[4]), n(m[5]), n(m[6]), m[7])
  m = text.match(RE_NUMERIC)
  if (m) {
    // Ambiguous 05/01/2024 is read day-first, unless only month-first is valid.
    const [a, b] = [+m[1], +m[2]]
    const [day, month] = b > 12 ? [b, a] : [a, b]
    return buildDate(+m[3], month, day, n(m[4]), n(m[5]), n(m[6]), m[7])
  }
  return undefined
}

type PropKind = 'tags' | 'created' | 'updated' | 'title'

const PROP_KEYS: Record<string, PropKind> = {}
const registerKeys = (kind: PropKind, keys: string[]) => keys.forEach((k) => (PROP_KEYS[k] = kind))
registerKeys('tags', [
  'tags',
  'tag',
  'labels',
  'label',
  'etiquettes',
  'etiquette',
  'keywords',
  'mots cles',
  'categories',
  'category',
])
registerKeys('created', [
  'created',
  'created time',
  'created at',
  'created on',
  'date created',
  'creation date',
  'creation',
  'createdat',
  'date de creation',
  'heure de creation',
  'cree le',
  'creee le',
  'cree',
])
registerKeys('updated', [
  'last edited',
  'last edited time',
  'last edited at',
  'last edited on',
  'last edit',
  'updated',
  'updated at',
  'updated time',
  'updated on',
  'last updated',
  'modified',
  'modified at',
  'date modified',
  'updatedat',
  'derniere modification',
  'derniere modif',
  'date de modification',
  'modifie le',
  'modifiee le',
  'derniere edition',
  'derniere mise a jour',
  'mise a jour',
  'derniere modification le',
])

function propKind(rawKey: string, frontMatter: boolean): PropKind | undefined {
  const key = rawKey
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[_\-\s]+/g, ' ')
    .trim()
  if (frontMatter && key === 'title') return 'title'
  if (frontMatter && key === 'date') return 'created'
  return PROP_KEYS[key]
}

interface PropEntry {
  key: string
  value: string
  /** YAML block-list items (`- a`). */
  items: string[]
  /** Original lines, re-emitted when the entry is not consumed. */
  raw: string[]
}

interface PageMeta {
  tags: string[]
  createdAt?: Date
  updatedAt?: Date
  title?: string
}

const unquote = (v: string) =>
  v
    .trim()
    .replace(/^(["'])(.*)\1$/, '$2')
    .trim()

function splitTags(entry: PropEntry): string[] {
  let value = entry.value.trim()
  if (value.startsWith('[') && value.endsWith(']')) value = value.slice(1, -1)
  const parts = [...value.split(','), ...entry.items]
  return parts
    .map((t) => unquote(t).replace(/^#+/, '').trim())
    .filter((t) => t.length > 0 && t.length <= 100)
}

/** Applies recognised entries to `meta`; returns the entries that must stay in the note body. */
function applyEntries(entries: PropEntry[], meta: PageMeta, frontMatter: boolean): PropEntry[] {
  const kept: PropEntry[] = []
  for (const entry of entries) {
    const kind = propKind(entry.key, frontMatter)
    const value = unquote(entry.value)
    if (kind === 'tags') {
      const seen = new Set(meta.tags.map((t) => t.toLowerCase()))
      for (const tag of splitTags(entry)) {
        if (!seen.has(tag.toLowerCase())) {
          seen.add(tag.toLowerCase())
          meta.tags.push(tag)
        }
      }
    } else if (kind === 'created' || kind === 'updated') {
      if (!value) continue // empty property: nothing to keep
      const date = parseLooseDate(value)
      if (!date) {
        kept.push(entry) // unparseable: keep the text rather than lose it
        continue
      }
      const field = kind === 'created' ? 'createdAt' : 'updatedAt'
      meta[field] ??= date
    } else if (kind === 'title') {
      if (value && !meta.title) meta.title = value
      else kept.push(entry)
    } else {
      kept.push(entry)
    }
  }
  return kept
}

/** YAML front matter (`---` … `---`) at the very start: simple `key: value`, `key: [a, b]` and `- item` lists. */
function extractFrontMatter(text: string): { entries: PropEntry[]; rest: string } | null {
  const m = text.match(/^\s*---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/)
  if (!m) return null
  const lines = m[1].split('\n')
  const first = lines.find((l) => l.trim())
  if (!first || !/^[\w][\w .-]*:/.test(first)) return null // a horizontal rule, not YAML
  const entries: PropEntry[] = []
  for (const line of lines) {
    const kv = line.match(/^([^\s#:][^:]*):[ \t]*(.*)$/)
    if (kv) {
      entries.push({ key: kv[1], value: kv[2], items: [], raw: [line] })
    } else if (entries.length > 0 && line.trim()) {
      const last = entries[entries.length - 1]
      last.raw.push(line)
      const item = line.match(/^\s*-\s+(.*)$/)
      if (item) last.items.push(item[1])
    }
  }
  return { entries, rest: text.slice(m[0].length) }
}

const entryLines = (entries: PropEntry[]) => entries.flatMap((e) => e.raw)

/** Notion "Key: value" lines directly under the title (after optional blank lines). */
function extractNotionProperties(after: string, meta: PageMeta): string {
  const lines = after.split('\n')
  let start = 0
  while (start < lines.length && !lines[start].trim()) start++
  let end = start
  while (end < lines.length && lines[end].trim()) end++
  const block = lines.slice(start, end)
  const entries: PropEntry[] = []
  for (const line of block) {
    const kv = line.match(/^([^\s:#>*\-|[!`][^:]{0,59}):[ \t]*(.*)$/)
    if (!kv) return after // prose paragraph, not a property block
    entries.push({ key: kv[1], value: kv[2], items: [], raw: [line] })
  }
  if (!entries.some((e) => propKind(e.key, false))) return after
  const kept = applyEntries(entries, meta, false)
  return [...lines.slice(0, start), ...entryLines(kept), ...lines.slice(end)].join('\n')
}

/**
 * One Markdown file → one note. The title is the first `# ` heading (removed from the body)
 * or the file name. Relative image links are resolved through `readAsset` (zip exports).
 */
export async function parseMarkdownFile(params: {
  filePath: string
  text: string
  notebook?: string
  readAsset?: (relativePath: string) => Promise<Buffer | null>
}): Promise<ImportedNote> {
  const { filePath, notebook, readAsset } = params
  let text = params.text.replace(/^﻿/, '').replace(/\r\n?/g, '\n')
  const meta: PageMeta = { tags: [] }

  const frontMatter = extractFrontMatter(text)
  let leftover = ''
  if (frontMatter) {
    text = frontMatter.rest
    leftover = entryLines(applyEntries(frontMatter.entries, meta, true)).join('\n\n')
  }

  let title = stripNotionId(path.basename(filePath, path.extname(filePath)))
  const heading = text.match(/^\s*#\s+(.+)\s*$/m)
  if (heading && text.trimStart().startsWith('#')) {
    title = heading[1].trim()
    const headingAtStart = text.slice(0, heading.index).trim() === ''
    const after = text.slice(heading.index! + heading[0].length)
    text =
      text.slice(0, heading.index) + (headingAtStart ? extractNotionProperties(after, meta) : after)
    if (meta.title && meta.title !== title)
      leftover = [`title: ${meta.title}`, leftover].filter(Boolean).join('\n\n')
  } else if (meta.title) {
    title = meta.title
  }
  if (leftover) text = `${leftover}\n\n${text.replace(/^\s+/, '')}`

  const assets: ImportedAsset[] = []
  if (readAsset) {
    const links = [...text.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)]
    for (const [full, alt, rawTarget] of links) {
      if (/^[a-z]+:/i.test(rawTarget)) continue // remote URL: kept as is
      let target: string
      try {
        target = decodeURIComponent(rawTarget)
      } catch {
        target = rawTarget
      }
      const data = await readAsset(path.posix.join(path.posix.dirname(filePath), target))
      if (!data) continue
      const key = `md-${assets.length}-${path.basename(target)}`
      assets.push({ key, data, fileName: path.basename(target) })
      text = text.replace(full, `![${alt}](${ASSET_PLACEHOLDER_PREFIX}${key})`)
    }
  }

  return {
    title: title || 'Untitled',
    html: toEditorTaskLists(markdownToHtml(text)),
    notebook,
    tags: meta.tags,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    assets,
  }
}
