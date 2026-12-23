import 'server-only'
import type { Note, Notebook } from '@prisma/client'
import { detectUserLanguage } from '@/lib/i18n/detect-user-language'
import { isSupportedLanguage, type SupportedLanguage } from '@/lib/i18n/languages'
import { loadTranslations } from '@/lib/i18n/load-translations'
import prisma from '@/lib/prisma'
import { htmlToBlockText, stripHtmlToPlainText, withoutFormulas } from '@/lib/text/plain-text'
import { exampleNotes, type ExampleNote } from './example-notes'

/**
 * The public demo calls no AI service. What it would propose (titles, labels, a notebook, related
 * notes) is imitated here: answers prepared for the example notes, and for the rest simple rules on
 * the words of the notes. The texts under `demo` in the locales tell visitors so.
 */

/** Longest text looked at, in characters. */
const MAX_LENGTH = 20_000
const MAX_TITLE_WORDS = 8
/** Chinese and Japanese are cut into much shorter words. */
const MAX_TITLE_WORDS_UNSPACED = 14
/** A word found in this many texts of the interface says nothing about the subject of a note. */
const COMMON_FROM = 4
/** Shared words from which two notes are about the same thing. */
const RELATED_FROM = 3
/** Shared words from which a note belongs with those of a notebook. */
const NOTEBOOK_FROM = 2

type Word = {
  text: string
  /** Same value for the forms of one word ("lemon", "lemons"), near enough for a demo. */
  key: string
  start: number
  end: number
  isCommon: boolean
  startsSentence: boolean
}

const commonWords = new Map<SupportedLanguage, Set<string>>()

function segment(text: string, language: SupportedLanguage) {
  return [...new Intl.Segmenter(language, { granularity: 'word' }).segment(text)].filter(
    (part) => part.isWordLike,
  )
}

/** The language of the example notes, whatever the one of the interface has become. */
async function languageOf(userId: string): Promise<SupportedLanguage> {
  const note = await prisma.note.findFirst({
    where: { userId, isDemo: true, language: { not: null } },
    select: { language: true },
  })
  const language = note?.language
  return isSupportedLanguage(language) ? language : detectUserLanguage()
}

function dayAndMonthNames(language: SupportedLanguage): string[] {
  const names = (options: Intl.DateTimeFormatOptions, dates: Date[]) =>
    dates.map((date) => new Intl.DateTimeFormat(language, options).format(date).toLowerCase())
  return [
    ...names(
      { weekday: 'long' },
      Array.from({ length: 7 }, (_, i) => new Date(2027, 0, i + 1)),
    ),
    ...names(
      { month: 'long' },
      Array.from({ length: 12 }, (_, i) => new Date(2027, i, 1)),
    ),
  ]
}

/** Words that every text of this language uses, found in the texts of the interface. */
async function commonWordsOf(language: SupportedLanguage): Promise<Set<string>> {
  const known = commonWords.get(language)
  if (known) return known

  const { demoNotes: _own, ...interfaceTexts } = await loadTranslations(language)
  const counts = new Map<string, number>()
  const visit = (value: unknown) => {
    if (typeof value === 'string') {
      const words = segment(value, language).map((part) => part.segment.toLowerCase())
      for (const word of new Set(words)) counts.set(word, (counts.get(word) ?? 0) + 1)
    } else if (value && typeof value === 'object') Object.values(value).forEach(visit)
  }
  visit(interfaceTexts)

  const common = new Set([
    ...[...counts].filter(([, n]) => n >= COMMON_FROM).map(([word]) => word),
    ...dayAndMonthNames(language),
  ])
  commonWords.set(language, common)
  return common
}

/** Cuts texts into words, for one language. */
async function wordReader(language: SupportedLanguage) {
  const common = await commonWordsOf(language)
  return (text: string): Word[] =>
    segment(text.slice(0, MAX_LENGTH), language).map((part) => {
      // "l’eau" is about "eau".
      const article = /^\p{L}{1,4}['’](?=\p{L}{2})/u.exec(part.segment)?.[0].length ?? 0
      const word = part.segment.slice(article)
      const lower = word.toLowerCase()
      const before = text.slice(Math.max(0, part.index - 4), part.index)
      const shortest = /^[\p{Script=Latin}\p{Script=Cyrillic}]/u.test(lower) ? 4 : 2
      return {
        text: word,
        key: lower.slice(0, 6),
        start: part.index,
        end: part.index + part.segment.length,
        isCommon: lower.length < shortest || /\d/.test(lower) || common.has(lower),
        startsSentence: part.index === 0 || /[.!?:。！？：\n]\s*$/.test(before),
      }
    })
}
type ReadWords = Awaited<ReturnType<typeof wordReader>>

const subjects = (words: Word[]) => new Set(words.filter((w) => !w.isCommon).map((w) => w.key))
const shared = (a: Set<string>, b: Set<string>) => [...a].filter((key) => b.has(key))
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const joinWords = (words: string[], language: SupportedLanguage) =>
  new Intl.ListFormat(language, { type: 'conjunction' }).format(words)

/** A capital inside a sentence: a proper noun, or any noun in German. */
const isName = (word: Word) => !word.startsSentence && /^\p{Lu}/u.test(word.text)

/** The words that say the most about a text, best first: repeated, then names, then long. */
function keywords(words: Word[]): Array<Word & { times: number }> {
  const found = new Map<string, { word: Word; score: number; times: number }>()
  for (const word of words) {
    if (word.isCommon) continue
    // A sentence of a note often starts with a verb ("Buy", "Ask"), which is not its subject.
    const place = word.startsSentence ? -1 : isName(word) ? 1 : 0
    const score = 3 + place + Math.min(word.text.length, 12) / 12
    const known = found.get(word.key)
    if (known) {
      known.score += score
      known.times += 1
      if (known.word.startsSentence) known.word = word
    } else found.set(word.key, { word, score, times: 1 })
  }
  return [...found.values()]
    .sort((a, b) => b.score - a.score)
    .map(({ word, times }) => ({ ...word, times }))
}

const readable = (content: string) => htmlToBlockText(withoutFormulas(content))

/** The start of a sentence, cut where it reads as a title. */
function shorten(sentence: string, readWords: ReadWords): string {
  const words = readWords(sentence)
  const most = /[\p{Script=Han}\p{Script=Hiragana}]/u.test(sentence)
    ? MAX_TITLE_WORDS_UNSPACED
    : MAX_TITLE_WORDS
  if (words.length === 0) return ''
  const pause = sentence.search(/[,;:!?。،؛，；：（(]|\.(\s|$)|\s[–—-]\s/)
  const beforePause = words.filter((word) => pause === -1 || word.end <= pause)
  const kept = (beforePause.length >= 3 ? beforePause : words).slice(0, most)
  // A title does not stop on "with the": back to the last word that carries a meaning.
  if (kept.length === most) {
    while (kept.length > 2 && kept[kept.length - 1].isCommon) kept.pop()
  }
  return capitalize(sentence.slice(words[0].start, kept[kept.length - 1].end))
}

function titlesFrom(text: string, language: SupportedLanguage, readWords: ReadWords): string[] {
  const sentences = text
    .split('\n')
    .flatMap((line) => [...new Intl.Segmenter(language, { granularity: 'sentence' }).segment(line)])
    .map((part) => part.segment.trim())
    .filter(Boolean)
  const [first = '', ...others] = sentences
  const best = keywords(readWords(text)).slice(0, 3)
  const bestKeys = new Set(best.map((word) => word.key))
  const richest = others
    .map((sentence) => ({ sentence, hits: shared(subjects(readWords(sentence)), bestKeys).length }))
    .sort((a, b) => b.hits - a.hits)[0]

  const titles = [
    shorten(first, readWords),
    best.length > 1
      ? capitalize(
          joinWords(
            best.sort((a, b) => a.start - b.start).map((word) => word.text),
            language,
          ),
        )
      : '',
    richest ? shorten(richest.sentence, readWords) : '',
  ]
  return titles.filter((title, i) => title && titles.indexOf(title) === i)
}

/** The example note that has this text, if any: its answers are prepared. */
async function exampleWith(
  content: string,
  language: SupportedLanguage,
): Promise<ExampleNote | undefined> {
  const start = (text: string) => stripHtmlToPlainText(text).slice(0, 40)
  const { notebooks, inbox } = await exampleNotes(language)
  return [...inbox, ...notebooks.flatMap((notebook) => notebook.notes)].find(
    (note) => start(note.content) === start(content),
  )
}

const demoNotes = (userId: string) =>
  prisma.note.findMany({
    where: { userId, trashedAt: null },
    orderBy: { updatedAt: 'desc' },
    take: 200,
  })

function labelsOf(note: Pick<Note, 'labels'>): string[] {
  try {
    const labels: unknown = JSON.parse(note.labels ?? '[]')
    return Array.isArray(labels) ? labels.filter((label) => typeof label === 'string') : []
  } catch {
    return []
  }
}

const subjectsOf = (note: Pick<Note, 'title' | 'content' | 'labels'>, readWords: ReadWords) =>
  subjects(readWords(`${note.title ?? ''}\n${readable(note.content)}\n${labelsOf(note)}`))

export async function simulateTitles(
  content: string,
  userId: string,
): Promise<Array<{ title: string; confidence: number }>> {
  const language = await languageOf(userId)
  const example = await exampleWith(content, language)
  const titles =
    example?.suggested?.titles ??
    titlesFrom(readable(content).slice(0, MAX_LENGTH), language, await wordReader(language))
  return titles.map((title, i) => ({ title, confidence: 90 - i * 10 }))
}

export async function simulateLabels(
  content: string,
  userId: string,
  notebookId?: string,
): Promise<Array<{ tag: string; confidence: number; isNewLabel?: boolean }>> {
  const language = await languageOf(userId)
  const example = await exampleWith(content, language)
  if (example) {
    const tags = example.suggested?.labels ?? example.labels
    return tags.map((tag) => ({ tag, confidence: 90 }))
  }

  const readWords = await wordReader(language)
  const words = readWords(readable(content))
  const own = subjects(words)
  const [labels, notes] = await Promise.all([
    prisma.label.findMany({ where: { userId, ...(notebookId ? { notebookId } : {}) } }),
    demoNotes(userId),
  ])
  const names = [...new Set(labels.map((label) => label.name))]
  const existing = names.filter((name) => {
    if (readWords(name).some((word) => words.some(({ key }) => key === word.key))) return true
    return notes.some(
      (note) =>
        labelsOf(note).includes(name) &&
        shared(own, subjectsOf(note, readWords)).length >= RELATED_FROM,
    )
  })
  const known = new Set(names.flatMap((name) => readWords(name).map((word) => word.key)))
  const unknown = keywords(words).filter((word) => !known.has(word.key) && !word.startsSentence)
  const fresh =
    unknown.find((word) => word.times > 1 || isName(word)) ??
    (existing.length === 0 ? unknown[0] : undefined)
  return [
    ...existing.slice(0, 2).map((tag) => ({ tag, confidence: 85 })),
    ...(fresh ? [{ tag: fresh.text, confidence: 70, isNewLabel: true }] : []),
  ]
}

/** Finds the notebook of a note; `reason` names the notes of this notebook that are the closest. */
async function notebookFinder(userId: string) {
  const language = await languageOf(userId)
  const readWords = await wordReader(language)
  const [notebooks, notes] = await Promise.all([
    prisma.notebook.findMany({ where: { userId, trashedAt: null }, orderBy: { order: 'asc' } }),
    demoNotes(userId),
  ])
  const known = notebooks.map((notebook) => ({
    notebook,
    name: subjects(readWords(notebook.name)),
    notes: notes
      .filter((note) => note.notebookId === notebook.id)
      .map((note) => ({ title: note.title, words: subjectsOf(note, readWords) })),
  }))

  return async (content: string): Promise<{ notebook: Notebook; reason: string } | null> => {
    const prepared = (await exampleWith(content, language))?.suggested
    const own = subjects(readWords(readable(content)))
    const [best] = known
      .map(({ notebook, name, notes }) => ({
        notebook,
        common: new Set([name, ...notes.map(({ words }) => words)].flatMap((w) => shared(own, w))),
        closest: notes
          .map(({ title, words }) => ({ title, common: shared(own, words).length }))
          .filter(({ title, common }) => title && common > 0)
          .sort((a, b) => b.common - a.common)
          .map(({ title }) => title ?? ''),
      }))
      .filter(({ notebook, common }) =>
        prepared ? notebook.name === prepared.notebook : common.size >= NOTEBOOK_FROM,
      )
      .sort((a, b) => b.common.size - a.common.size)
    if (!best) return null
    const reasons = prepared?.related ?? best.closest.slice(0, 2)
    return { notebook: best.notebook, reason: joinWords(reasons, language) }
  }
}

export async function simulateNotebook(content: string, userId: string): Promise<Notebook | null> {
  return (await (await notebookFinder(userId))(content))?.notebook ?? null
}

/** Files the notes of the inbox, in the format of `batchOrganizationService`. */
export async function simulateOrganization(userId: string) {
  const [notes, findNotebook] = await Promise.all([demoNotes(userId), notebookFinder(userId)])
  const inbox = notes.filter((note) => !note.notebookId && !note.isArchived)
  const found = await Promise.all(
    inbox.map(async (note) => ({ note, match: await findNotebook(note.content) })),
  )

  const notebooks = new Map<string, Notebook>()
  for (const { match } of found) if (match) notebooks.set(match.notebook.id, match.notebook)
  return {
    notebooks: [...notebooks.values()].map((notebook) => ({
      notebookId: notebook.id,
      notebookName: notebook.name,
      notebookIcon: notebook.icon,
      notebookColor: notebook.color,
      notes: found.flatMap(({ note, match }) =>
        match?.notebook.id === notebook.id
          ? [
              {
                noteId: note.id,
                title: note.title,
                content: stripHtmlToPlainText(note.content),
                confidence: 0.85,
                reason: match.reason,
              },
            ]
          : [],
      ),
    })),
    totalNotes: inbox.length,
    unorganizedNotes: found.filter(({ match }) => !match).length,
  }
}

/** Notes linked to this one or about the same thing, in the format of `memoryEchoService`. */
export async function simulateConnections(noteId: string, userId: string) {
  const language = await languageOf(userId)
  const [notes, links] = await Promise.all([
    demoNotes(userId),
    prisma.noteLink.findMany({
      where: { OR: [{ sourceNoteId: noteId }, { targetNoteId: noteId }] },
      select: { sourceNoteId: true, targetNoteId: true },
    }),
  ])
  const note = notes.find(({ id }) => id === noteId)
  if (!note) return []

  const readWords = await wordReader(language)
  const own = subjectsOf(note, readWords)
  const linked = new Set(links.flatMap((link) => [link.sourceNoteId, link.targetNoteId]))
  const prepared = (await exampleWith(note.content, language))?.suggested
  return notes
    .filter(({ id }) => id !== noteId)
    .map((other) => {
      const isKnown = linked.has(other.id) || prepared?.related.includes(other.title ?? '') === true
      const common = shared(own, subjectsOf(other, readWords)).length
      return {
        note1: note,
        note2: other,
        similarityScore: isKnown
          ? 0.86
          : common >= RELATED_FROM
            ? Math.min(0.82, 0.6 + common * 0.04)
            : 0,
        daysApart: Math.round(
          Math.abs(note.createdAt.getTime() - other.createdAt.getTime()) / 86_400_000,
        ),
      }
    })
    .filter(({ similarityScore }) => similarityScore > 0)
    .sort((a, b) => b.similarityScore - a.similarityScore)
    .slice(0, 5)
}
