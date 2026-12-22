import { prisma } from '@/lib/prisma'
import { noteToSource } from '@/lib/ai/note-source'
import { getChatProvider } from '@/lib/ai/factory'
import { getSystemConfig } from '@/lib/config'
import { languageName } from '@/lib/ai/language-names'
import { getNoteDisplayTitle } from '@/lib/note-preview'

export interface NotebookSummary {
  notebookId: string
  notebookName: string
  notebookIcon: string | null
  summary: string // Markdown formatted summary
  /** Notes as numbered in the prompt: [n] in the summary refers to sources[n - 1]. */
  sources: { id: string; title: string }[]
  stats: {
    totalNotes: number
    totalLabels: number
    labelsUsed: string[]
  }
  generatedAt: Date
}

/** Section titles and the word for « notebook », per interface language (the model must not translate them itself). */
const SUMMARY_WORDS: Record<
  string,
  { overview: string; themes: string; byNote: string; actions: string; notebook: string }
> = {
  fr: {
    overview: 'L’essentiel',
    themes: 'Thèmes',
    byNote: 'Note par note',
    actions: 'Actions et échéances',
    notebook: 'carnet',
  },
  en: {
    overview: 'Overview',
    themes: 'Themes',
    byNote: 'Note by note',
    actions: 'Actions and deadlines',
    notebook: 'notebook',
  },
  de: {
    overview: 'Das Wichtigste',
    themes: 'Themen',
    byNote: 'Notiz für Notiz',
    actions: 'Aufgaben und Fristen',
    notebook: 'Notizbuch',
  },
  es: {
    overview: 'Lo esencial',
    themes: 'Temas',
    byNote: 'Nota por nota',
    actions: 'Acciones y plazos',
    notebook: 'cuaderno',
  },
  it: {
    overview: 'L’essenziale',
    themes: 'Temi',
    byNote: 'Nota per nota',
    actions: 'Azioni e scadenze',
    notebook: 'taccuino',
  },
  pt: {
    overview: 'O essencial',
    themes: 'Temas',
    byNote: 'Nota a nota',
    actions: 'Ações e prazos',
    notebook: 'caderno',
  },
  nl: {
    overview: 'De kern',
    themes: 'Thema’s',
    byNote: 'Per notitie',
    actions: 'Acties en deadlines',
    notebook: 'notitieboek',
  },
  pl: {
    overview: 'Najważniejsze',
    themes: 'Tematy',
    byNote: 'Notatka po notatce',
    actions: 'Działania i terminy',
    notebook: 'notatnik',
  },
  ru: {
    overview: 'Главное',
    themes: 'Темы',
    byNote: 'По заметкам',
    actions: 'Действия и сроки',
    notebook: 'блокнот',
  },
  ar: {
    overview: 'الخلاصة',
    themes: 'المحاور',
    byNote: 'ملاحظة بملاحظة',
    actions: 'المهام والمواعيد',
    notebook: 'دفتر',
  },
  fa: {
    overview: 'خلاصه',
    themes: 'موضوع‌ها',
    byNote: 'یادداشت به یادداشت',
    actions: 'کارها و مهلت‌ها',
    notebook: 'دفترچه',
  },
  hi: {
    overview: 'मुख्य बातें',
    themes: 'विषय',
    byNote: 'नोट दर नोट',
    actions: 'कार्य और समय-सीमाएँ',
    notebook: 'नोटबुक',
  },
  ja: {
    overview: '要点',
    themes: 'テーマ',
    byNote: 'ノートごと',
    actions: 'タスクと期限',
    notebook: 'ノートブック',
  },
  ko: {
    overview: '핵심',
    themes: '주제',
    byNote: '노트별 요약',
    actions: '할 일과 기한',
    notebook: '노트북',
  },
  zh: {
    overview: '要点',
    themes: '主题',
    byNote: '逐条笔记',
    actions: '待办与截止日期',
    notebook: '笔记本',
  },
}

/**
 * Service for generating AI-powered notebook summaries
 *
 */
class NotebookSummaryService {
  /**
   * Generate a summary for a notebook
   * @param notebookId - Notebook ID
   * @param userId - User ID (for authorization)
   * @returns Notebook summary or null
   */
  async generateSummary(
    notebookId: string,
    userId: string,
    language: string = 'en',
  ): Promise<NotebookSummary | null> {
    // 1. Get notebook with notes and labels
    const notebook = await prisma.notebook.findFirst({
      where: {
        id: notebookId,
        userId,
      },
      include: {
        labels: {
          select: {
            id: true,
            name: true,
          },
        },
        _count: {
          select: { notes: true },
        },
      },
    })

    if (!notebook) {
      throw new Error('Notebook not found')
    }

    // Get all notes in this notebook
    const notes = await prisma.note.findMany({
      where: {
        notebookId,
        userId,
        trashedAt: null,
      },
      select: {
        id: true,
        title: true,
        content: true,
        createdAt: true,
        updatedAt: true,
        labelRelations: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        updatedAt: 'desc',
      },
      take: 100, // Limit to 100 most recent notes for summary
    })

    if (notes.length === 0) {
      return null
    }

    // 2. Generate summary using AI
    const summary = await this.generateAISummary(notes, notebook, language)

    // 3. Get labels used in this notebook
    const labelsUsed = Array.from(
      new Set(notes.flatMap((note) => note.labelRelations.map((l) => l.name))),
    )

    return {
      notebookId: notebook.id,
      notebookName: notebook.name,
      notebookIcon: notebook.icon,
      summary,
      sources: notes.map((n) => ({
        id: n.id,
        title: getNoteDisplayTitle({ title: n.title, content: n.content || '', type: 'text' }, ''),
      })),
      stats: {
        totalNotes: notebook._count.notes,
        totalLabels: notebook.labels.length,
        labelsUsed,
      },
      generatedAt: new Date(),
    }
  }

  /**
   * Use AI to generate notebook summary
   */
  private async generateAISummary(notes: any[], notebook: any, language: string): Promise<string> {
    // Build notes summary for AI
    // ~20 000 characters shared between the notes, structure kept (headings, lists).
    const perNote = Math.min(2_000, Math.max(400, Math.floor(20_000 / Math.max(1, notes.length))))
    const notesSummary = notes
      .map((note, index) => {
        const title = getNoteDisplayTitle(
          { title: note.title, content: note.content || '', type: 'text' },
          'Untitled',
        )
        const content = noteToSource(note.content || '', { maxChars: perNote }).text
        const labels = note.labelRelations.map((l: any) => l.name).join(', ')
        const date = new Date(note.createdAt).toLocaleDateString('fr-FR')

        return `[${index + 1}] **${title}** (${date})
${labels ? `Labels: ${labels}` : ''}
${content}`
      })
      .join('\n\n')

    const prompt = this.buildPrompt(notesSummary, notebook.name, language)

    try {
      const config = await getSystemConfig()
      const provider = getChatProvider(config)
      const summary = await provider.generateText(prompt)
      return summary.trim()
    } catch (error) {
      console.error('Failed to generate notebook summary:', error)
      throw error
    }
  }

  /**
   * Prompt: a working document for the reader, not a showcase of the AI. Plain Markdown that
   * the dialog turns into a table of contents, sections and note links: `##` sections, `###`
   * sub-sections, one `-` bullet per line, `- [ ]` for actions, [n] to cite note n. No emojis.
   */
  private buildPrompt(notesSummary: string, notebookName: string, language: string = 'en'): string {
    const code = (language || 'en').toLowerCase().slice(0, 2)
    const lang = languageName(code) || 'English'
    const w = SUMMARY_WORDS[code] ?? SUMMARY_WORDS.en
    return `You summarise a notebook for its owner: they want to know WHAT THEIR NOTES SAY, quickly, without rereading them. You are a summariser, not a reviewer.

NOTEBOOK: ${notebookName}

NOTES (each starts with its number in brackets):
${notesSummary}

Write the summary in ${lang}, in Markdown, following exactly this structure, with these exact section titles. In ${lang}, call the notebook a « ${w.notebook} ».

## ${w.overview}
Three to five sentences that summarise the content of the notebook as a whole: the subject, the main ideas, what has been decided or learned.

## ${w.themes}
One \`###\` sub-section per theme (two to six themes, short titles without numbering). Under each, a short paragraph restating the content, then two to five bullets with the key facts, ideas, figures, definitions or decisions from the notes. End each bullet with the numbers of the notes it comes from, like [2] or [2][5].

## ${w.byNote}
One bullet per note, in the order given: \`- **Note title** [n] — what the note says, in one or two sentences.\` If there are more than 30 notes, keep only the 30 most substantial ones.

## ${w.actions}
Only if the notes themselves contain tasks, to-dos or dates: a task list \`- [ ] action — deadline if any [n]\`. If they contain none, omit this whole section.

RULES
- Summarise the content. Do NOT critique, grade or audit the notes: no remarks on missing, incomplete or truncated content, no "points of attention", no advice, no corrections of what the notes say.
- No emojis, no decorative symbols, no "•" characters: bullets are "- " at the start of a line, one item per line.
- No title before the first section, no introduction, no conclusion, no closing sentence.
- Bold only the key term at the start of a bullet when it helps scanning; never whole sentences.
- Cite with [n] where n is the note number above; never invent a number.
- Do not count notes or list statistics: the app shows them.
- Use only what is in the notes; do not add outside knowledge.
- Plain tone, concise sentences.`
  }
}

// Export singleton instance
export const notebookSummaryService = new NotebookSummaryService()
