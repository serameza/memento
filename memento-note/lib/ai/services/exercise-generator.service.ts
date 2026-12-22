/**
 * Practice exercises from a note: the model writes varied questions with worked solutions,
 * grounded in the note only; the code renders them as one revision note (each solution hidden
 * in a toggle).
 */
import { z } from 'zod'
import { getChatProvider } from '../factory'
import { getSystemConfig } from '@/lib/config'
import { generateJson } from '@/lib/ai/json-output'
import { noteToSource } from '@/lib/ai/note-source'
import { escapeHtml, markdownToNoteHtml } from '@/lib/ai/markdown-to-note-html'
import { languageName } from '@/lib/ai/language-names'

type ExerciseDifficulty = 'easy' | 'medium' | 'hard'

interface GeneratedExercise {
  kind: 'mcq' | 'short' | 'problem' | 'true_false'
  difficulty: ExerciseDifficulty
  question: string
  choices?: string[]
  answer: string
  explanation?: string
}

const exerciseSchema = z.object({
  exercises: z
    .array(
      z.object({
        kind: z.enum(['mcq', 'short', 'problem', 'true_false']).catch('short'),
        difficulty: z.enum(['easy', 'medium', 'hard']).catch('medium'),
        question: z.string().min(3),
        choices: z.array(z.string()).max(6).optional().nullable(),
        answer: z.string().min(1),
        explanation: z.string().optional().nullable(),
      }),
    )
    .min(1),
})

const SYSTEM = `You are a teacher who writes practice exercises from a student's notes.

Rules:
- Every question must be answerable from the notes alone. Do not test facts that are not in the notes.
- Vary the kinds: "mcq" (4 choices, exactly one correct), "true_false", "short" (one sentence or a value), "problem" (several steps, for notes with formulas, methods or data).
- Go from easy to hard: recall first, then understanding, then application.
- answer: the correct answer (for mcq, the text of the correct choice). explanation: the worked solution or the reason, step by step for problems, citing the relevant idea of the notes.
- Write in Markdown; formulas in LaTeX between $…$ (inline) or $$…$$ (display).
- Write questions, choices, answers and explanations in the requested language.

Reply with JSON only: {"exercises":[{"kind":"mcq","difficulty":"easy","question":"…","choices":["…","…","…","…"],"answer":"…","explanation":"…"}]}`

class ExerciseGeneratorService {
  async generate(
    noteTitle: string,
    noteContent: string,
    options: { count?: number; noteLanguage?: string | null; uiLanguage?: string },
  ): Promise<GeneratedExercise[]> {
    const count = Math.min(10, Math.max(3, options.count || 6))
    const language = languageName(options.noteLanguage) ?? 'the language the notes are written in'
    const source = noteToSource(noteContent, { maxChars: 10_000 })
    const config = await getSystemConfig()
    const { exercises } = await generateJson({
      model: getChatProvider(config).getModel(),
      system: SYSTEM,
      prompt: `Write ${count} exercises. Language: ${language}.\n\nNOTES: ${noteTitle}\n<<<\n${source.text}\n>>>`,
      schema: exerciseSchema,
      temperature: 0.5,
      maxOutputTokens: 6_000,
    })
    return exercises.slice(0, count).map((e) => ({
      kind: e.kind,
      difficulty: e.difficulty,
      question: e.question,
      choices: e.kind === 'mcq' && e.choices?.length ? e.choices : undefined,
      answer: e.answer,
      explanation: e.explanation || undefined,
    }))
  }
}

export const exerciseGeneratorService = new ExerciseGeneratorService()

const LABELS = {
  fr: {
    title: (t: string) => `Exercices — ${t}`,
    intro: (t: string) =>
      `Exercices d’entraînement tirés de la note « ${t} ». Cherchez d’abord, puis ouvrez le corrigé.`,
    exercise: 'Exercice',
    solution: 'Corrigé',
    answer: 'Réponse\u202f:',
    difficulty: { easy: 'facile', medium: 'moyen', hard: 'difficile' },
    trueFalse: 'Vrai ou faux ?',
  },
  en: {
    title: (t: string) => `Exercises — ${t}`,
    intro: (t: string) =>
      `Practice exercises from the note “${t}”. Try first, then open the solution.`,
    exercise: 'Exercise',
    solution: 'Solution',
    answer: 'Answer:',
    difficulty: { easy: 'easy', medium: 'medium', hard: 'hard' },
    trueFalse: 'True or false?',
  },
} as const

/** One revision note holding every exercise, solutions folded away. */
export function renderExercisesNote(
  noteTitle: string,
  exercises: GeneratedExercise[],
  lang: 'fr' | 'en',
): { title: string; html: string } {
  const L = LABELS[lang]
  const parts = [`<p>${escapeHtml(L.intro(noteTitle))}</p>`]
  exercises.forEach((ex, i) => {
    parts.push(`<h2>${L.exercise} ${i + 1} · ${L.difficulty[ex.difficulty]}</h2>`)
    if (ex.kind === 'true_false') parts.push(`<p><strong>${L.trueFalse}</strong></p>`)
    parts.push(markdownToNoteHtml(ex.question))
    if (ex.choices?.length) {
      parts.push(
        `<ol type="A">${ex.choices.map((c) => `<li>${markdownToNoteHtml(c).replace(/^<p>([\s\S]*)<\/p>\s*$/, '$1')}</li>`).join('')}</ol>`,
      )
    }
    const solution = [
      `<p><strong>${L.solution}</strong></p>`,
      `<p><strong>${L.answer}</strong></p>`,
      markdownToNoteHtml(ex.answer),
      ex.explanation ? markdownToNoteHtml(ex.explanation) : '',
    ].join('')
    parts.push(`<div data-type="toggle-block" data-opened="false">${solution}</div>`)
  })
  return { title: L.title(noteTitle), html: parts.join('\n') }
}
