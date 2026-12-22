import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { cache } from 'react'
import type { SupportedLanguage } from '@/lib/i18n/languages'
import { getTranslationValue, loadTranslations } from '@/lib/i18n/load-translations'

/**
 * Chapters of the guide, in reading order. Each one is `content/help/<slug>.md` in English and
 * `content/help/<language>/<slug>.md` in the other languages; the value is the screenshot that stands
 * for it on the index. The title of a group is the text `help.groups.<id>`.
 */
const HELP_GROUPS: { id: string; topics: Record<string, string> }[] = [
  { id: 'start', topics: { 'first-steps': 'note', today: 'today' } },
  { id: 'notes', topics: { writing: 'note-image', notebooks: 'gallery', search: 'search-words' } },
  {
    id: 'think',
    topics: {
      connections: 'insights',
      assistant: 'diagram-done',
      review: 'review-back',
      agents: 'agents-list',
      workshop: 'brainstorm',
    },
  },
  {
    id: 'exchange',
    topics: { publishing: 'publish', 'import-export': 'settings-data', 'ai-tools': 'settings-mcp' },
  },
  { id: 'setup', topics: { settings: 'settings-appearance', administration: 'admin' } },
]

const HELP_COVERS: Record<string, string> = Object.assign(
  {},
  ...HELP_GROUPS.map((group) => group.topics),
)

interface HelpTopic {
  slug: string
  title: string
  /** First paragraph, shown under the title and on the index. */
  summary: string
  /** Name of the screenshot shown on the index. */
  cover: string
  needsAi: boolean
  /** The address of a section comes from its English title, so that it is the same in every language. */
  sections: { id: string; title: string }[]
  /** Markdown after the title and the summary. */
  body: string
}

/** The paragraphs of a chapter; in English when it is not translated yet. */
async function readChapter(slug: string, language: SupportedLanguage): Promise<string[]> {
  const folder = path.join(process.cwd(), 'content', 'help')
  const file = path.join(folder, language === 'en' ? '' : language, `${slug}.md`)
  try {
    return (await readFile(file, 'utf8')).trim().split(/\n{2,}/)
  } catch (error) {
    if (language === 'en') throw error
    return readChapter(slug, 'en')
  }
}

const sectionTitles = (paragraphs: string[]) =>
  paragraphs.filter((text) => text.startsWith('## ')).map((text) => text.slice(3))

const sectionId = (englishTitle: string) =>
  englishTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

/** Whether an emphasized text is the "Needs AI" mark, `label` in the language of the guide. */
export function isAiMark(text: string, label: string): boolean {
  return text.replace(/[.。।:：\s]+$/, '') === label
}

/** A chapter, or null when the address does not name one (never a path taken from the address). */
export const loadHelpTopic = cache(
  async (slug: string, language: SupportedLanguage): Promise<HelpTopic | null> => {
    if (!Object.hasOwn(HELP_COVERS, slug)) return null
    const [[heading, summary, ...body], english, texts] = await Promise.all([
      readChapter(slug, language),
      readChapter(slug, 'en'),
      loadTranslations(language),
    ])
    const mark = summary.match(/^_([^_]+)_\s*/)
    const needsAi = mark !== null && isAiMark(mark[1], getTranslationValue(texts, 'help.needsAi'))
    const englishTitles = sectionTitles(english)
    return {
      slug,
      title: heading.replace(/^#\s+/, ''),
      summary: needsAi ? summary.slice(mark[0].length) : summary,
      cover: HELP_COVERS[slug],
      needsAi,
      sections: sectionTitles(body).map((title, index) => ({
        id: sectionId(englishTitles[index] ?? `section ${index + 1}`),
        title,
      })),
      body: body.join('\n\n'),
    }
  },
)

export const loadHelpGroups = cache(async (language: SupportedLanguage) =>
  Promise.all(
    HELP_GROUPS.map(async ({ id, topics }) => ({
      id,
      topics: (
        await Promise.all(Object.keys(topics).map((slug) => loadHelpTopic(slug, language)))
      ).filter((topic) => topic !== null),
    })),
  ),
)
