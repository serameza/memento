import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { cache } from 'react'

/**
 * Chapters of the guide, in reading order. Each one is `content/help/<slug>.md`, in English; the value
 * is the screenshot that stands for it on the index.
 */
const HELP_GROUPS: { title: string; topics: Record<string, string> }[] = [
  { title: 'Get started', topics: { 'first-steps': 'note', today: 'today' } },
  {
    title: 'Your notes',
    topics: { writing: 'note-image', notebooks: 'gallery', search: 'search-words' },
  },
  {
    title: 'Think further',
    topics: {
      connections: 'insights',
      assistant: 'diagram-done',
      review: 'review-back',
      agents: 'agents-list',
      workshop: 'brainstorm',
    },
  },
  {
    title: 'In and out',
    topics: { publishing: 'publish', 'import-export': 'settings-data', 'ai-tools': 'settings-mcp' },
  },
  { title: 'Set up', topics: { settings: 'settings-appearance', administration: 'admin' } },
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
  sections: { id: string; title: string }[]
  /** Markdown after the title and the summary. */
  body: string
}

export function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

const NEEDS_AI = /^_Needs? AI\.?:?_\s*/

/** A chapter, or null when the address does not name one (never a path taken from the address). */
export const loadHelpTopic = cache(async (slug: string): Promise<HelpTopic | null> => {
  if (!Object.hasOwn(HELP_COVERS, slug)) return null
  const file = path.join(process.cwd(), 'content', 'help', `${slug}.md`)
  const [heading, summary, ...rest] = (await readFile(file, 'utf8')).trim().split(/\n{2,}/)
  const body = rest.join('\n\n')
  return {
    slug,
    title: heading.replace(/^#\s+/, ''),
    summary: summary.replace(NEEDS_AI, ''),
    cover: HELP_COVERS[slug],
    needsAi: NEEDS_AI.test(summary),
    sections: [...body.matchAll(/^## (.+)$/gm)].map(([, title]) => ({
      id: headingId(title),
      title,
    })),
    body,
  }
})

export const loadHelpGroups = cache(async () =>
  Promise.all(
    HELP_GROUPS.map(async ({ title, topics }) => ({
      title,
      topics: (await Promise.all(Object.keys(topics).map(loadHelpTopic))).filter(
        (topic) => topic !== null,
      ),
    })),
  ),
)
