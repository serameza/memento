/**
 * Notes → slide deck.
 *
 * One model call writes the whole deck (every title, point and speaker note) from the note as
 * structured Markdown. The code then checks the draft against the note (`normalizeDeck`), renders
 * it, and saves it as a canvas. No slide is ever filled in by code: a slide the model got wrong
 * is rewritten as text or dropped.
 */
import { prisma } from '@/lib/prisma'
import { getSystemConfig } from '@/lib/config'
import { getSlidesProvider } from '@/lib/ai/factory'
import { generateJson } from '@/lib/ai/json-output'
import { LANGUAGE_NAMES } from '@/lib/ai/language-names'
import { noteToSource, notesToSource, type NoteSource } from '@/lib/ai/note-source'
import { deckDraftSchema, deckHasSubstance, normalizeDeck, type Deck } from './spec'
import type { SlideFix } from './fixes'
import { renderDeckHtml } from './render-html'
import { deckLanguage } from './language'
import { resolveSlideTheme, type SlideThemeId } from './themes'
import {
  SLIDE_COUNT_MAX,
  SLIDE_COUNT_MIN,
  normalizeIntent,
  type SlideAudience,
  type SlideIntent,
  type SlidePurpose,
} from './intent'

interface GenerateDeckParams {
  userId: string
  noteIds?: string[]
  sourceNotebookId?: string | null
  theme?: string | null
  intent?: SlideIntent | null
  /** Interface language, used when the notes' language is unknown */
  uiLang?: 'fr' | 'en'
}

interface GenerateDeckResult {
  canvasId: string
  title: string
  slideCount: number
  fixes: SlideFix[]
}

export class DeckGenerationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DeckGenerationError'
  }
}

export const PURPOSE_GUIDE: Record<SlidePurpose, string> = {
  auto: 'Choose the structure that fits the notes. Course or training material: a lesson (objectives → concepts → examples or exercises → takeaways). Client meeting, kick-off, audit or mission notes: context and goals → findings → options and recommendation → plan → next steps. Coaching or session notes: situation → what was explored → decisions → next steps. Other work notes: a report. Anything else: a synthesis.',
  proposal:
    "A client proposal or mission kick-off: cover → the client's context and need → objectives → scope and approach → planning as steps (dates only if written in the notes) → next steps as takeaways. Use only what the notes say: no price, deliverable, date, team member or commitment they do not state; leave out a part the notes do not cover rather than filling it.",
  workshop:
    'A workshop or training session to run with a group: cover → objectives for participants → the sequence of modules or activities as steps (durations only if written in the notes) → the exercises or activities the notes describe → key takeaways. Put facilitation cues and debrief questions in the speaker notes when the notes allow it; never invent an exercise, case or timing.',
  course:
    'A lesson or revision material: cover → what learners will be able to do → key concepts and definitions → worked examples, formulas or exercises from the notes → common pitfalls if the notes mention any → the session agenda as steps if the notes give one → takeaways. Put check-your-understanding or debrief questions in the speaker notes when the notes allow it.',
  summary:
    'A short synthesis: cover → the main message as a statement → the few ideas that support it → takeaways. Fewer, denser slides.',
  project:
    'A project update: cover → overall status in one statement → what was done (figures only if written in the notes) → problems or risks, and how they are handled if the notes say → next steps (steps layout) → decisions or help needed as takeaways, with owners and dates when the notes give them.',
  board:
    'A briefing for decision-makers: cover → the bottom line first as a statement → evidence (figures, chart only with numbers from the notes) → options or risks → the decision asked for as takeaways.',
  pitch:
    'A pitch: cover → the problem → the solution → how it works → proof (figures from the notes) → plan → what is asked of the audience.',
  strategy:
    'A strategy review: cover → situation → options compared → recommendation as a statement → roadmap as steps → takeaways.',
}

const AUDIENCE_GUIDE: Record<SlideAudience, string> = {
  auto: '',
  student:
    'Audience: students. Define terms before using them, prefer examples, keep one concept per slide.',
  team: 'Audience: the team doing the work. Be concrete: who does what, by when, as far as the notes say.',
  board: 'Audience: executives. Lead with conclusions and numbers, cut background.',
  client:
    'Audience: a client. Frame each point by what it means for the client, using only what the notes say; no internal jargon or shorthand.',
  general: 'Audience: the general public. Plain words, no jargon, explain any technical term.',
}

const SYSTEM_PROMPT = `You turn notes into a slide deck that a consultant, trainer or coach can present as is to a client, a team or a group of learners. You write the complete text of every slide and what the presenter says.

PRINCIPLES
1. Fidelity. Use only information present in the notes. Rephrase, condense, reorder and group freely, but never add facts, numbers, dates, names, owners, deadlines, examples, quotations, causes, benefits, risk mitigations, status claims ("already handled", "on track") or gendered pronouns that the notes do not state. Leave out an optional field the notes cannot fill. Thin notes give a short deck: never pad.
2. A storyline, not a list of topics. Open with why it matters (context, problem or goal), then the substance, and end with what follows: the recommendation, the decision asked for, the next steps or what to remember. Read in sequence, the slide titles alone tell the story.
3. One idea per slide. The slide title states that idea as a short sentence (at most 12 words), not a topic label. Good: "Le rendement chute au-delà de 30 °C". Bad: "Rendement".
4. The audience glances at slides; details go in the speaker notes. Slide text is short phrases (at most 15 words per point, no full stop at the end), never paragraphs.
5. Speaker notes. Every slide except the cover has "notes": 2 to 4 sentences the presenter says aloud, built from details of the notes that are not on the slide, ending with a transition to the next slide when it helps. Notes follow the fidelity rule too.
6. Choose the layout from the shape of the content and vary layouts. Never more than two "points" slides in a row.
7. Write every slide text and every speaker note in the requested language, even though these instructions are in English. Keep names, technical terms, figures and formulas as they appear in the notes.
8. When the notes list actions or next steps, the last slide lists them (takeaways), each with its owner and date when the notes give them, e.g. "Send the proposal — Claire, Friday".

LAYOUTS (every slide also takes "notes")
- title {layout,title,subtitle?}: first slide only. title = what the deck is about, stated clearly; subtitle = context (client, course, project, date) if the notes give it.
- section {layout,title,subtitle?}: divider between parts, only in decks of 9 or more slides with clear parts.
- points {layout,title,points:[{text,detail?}]}: 2 to 5 points; detail = one short supporting fact written in the notes, only when there is one (no commentary).
- statement {layout,title?,statement,support?}: one key message, goal, recommendation or definition in large type; title is an optional short lead-in.
- columns {layout,title,columns:[{heading,text}]}: 2 to 4 parallel items (types, factors, pillars, roles, steps of a method).
- compare {layout,title,left:{heading,points[]},right:{heading,points[]},verdict?}: two options, before/after, advantages/drawbacks, wrong/right.
- steps {layout,title,steps:[{label,text}]}: 2 to 6 ordered steps, phases or dated events; label = a date, time or period written in the notes, otherwise "1", "2"… (never an invented word such as "Next").
- figures {layout,title,figures:[{value,label}],context?}: 1 to 4 key numbers written in the notes (value like "42 %" or "3,2 M€").
- chart {layout,title,kind,unit?,data:[{label,value}],takeaway?}: only when the notes give 3 or more comparable values in the same unit. value = a plain number copied from the notes. kind = "line" for change over time, "pie" for parts of a whole, "bar" to compare. takeaway = what the chart shows, in one sentence.
- table {layout,title,headers[],rows[][]}: structured data from the notes, at most 6 columns and 7 rows.
- formula {layout,title,formulas:[{latex,meaning?}],explanation?}: only real formulas from the notes, as valid KaTeX LaTeX without $ delimiters; meaning = what it gives or what the symbols stand for.
- image {layout,title,image,caption?,points?}: image = the number N of an image the notes list as [Image N: …]. Use it when the image supports the slide's idea.
- quote {layout,quote,source?}: only words quoted in the notes, copied exactly, with who said them if the notes say.
- takeaways {layout,title,points[]}: last slide, 3 to 5 things to remember, decisions or next steps.

Inline math is allowed in any text as $…$, only for real mathematics. Money stays as written in the notes ("$150", "180 k€").

OUTPUT: one JSON object and nothing else, shaped like this (every slide after the cover has "notes"):
{"title":"…","subtitle":"…","slides":[{"layout":"title","title":"…","subtitle":"…"},{"layout":"statement","title":"…","statement":"…","notes":"…"},{"layout":"points","title":"…","points":[{"text":"…","detail":"…"}],"notes":"…"}]}`

/** Slides to aim for when the user leaves the count on auto. */
function autoSlideRange(wordCount: number, notebook: boolean): { min: number; max: number } {
  const base =
    wordCount < 120 ? 4 : wordCount < 300 ? 6 : wordCount < 700 ? 8 : wordCount < 1500 ? 10 : 12
  const target = notebook ? Math.max(6, base) : base
  return { min: Math.max(SLIDE_COUNT_MIN, target - 1), max: Math.min(SLIDE_COUNT_MAX, target + 1) }
}

async function loadNotes(params: GenerateDeckParams) {
  const select = { id: true, title: true, content: true, language: true } as const
  if (params.noteIds?.length) {
    const notes = await prisma.note.findMany({
      where: { id: { in: params.noteIds }, userId: params.userId, trashedAt: null },
      select,
    })
    // Keep the order the caller asked for.
    return params.noteIds
      .map((id) => notes.find((n) => n.id === id))
      .filter((n): n is NonNullable<typeof n> => !!n)
  }
  if (params.sourceNotebookId) {
    return prisma.note.findMany({
      where: {
        notebookId: params.sourceNotebookId,
        userId: params.userId,
        isArchived: false,
        trashedAt: null,
      },
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
      take: 25,
      select,
    })
  }
  return []
}

export function buildPrompt(opts: {
  source: NoteSource
  intent: SlideIntent
  language: string
  range: { min: number; max: number }
  notebook: boolean
}): string {
  const { source, intent, language, range } = opts
  const count = intent.slideCount
    ? `exactly ${intent.slideCount} slides, cover and last slide included`
    : `between ${range.min} and ${range.max} slides, cover and last slide included — fewer if the notes are thin`
  const images = source.images.length
    ? source.images.map((img) => `[Image ${img.index}${img.alt ? `: ${img.alt}` : ''}]`).join(', ')
    : 'none'
  return [
    `Deck type: ${PURPOSE_GUIDE[intent.purpose ?? 'auto']}`,
    AUDIENCE_GUIDE[intent.audience ?? 'auto'],
    `Length: ${count}.`,
    `Language of all slide text and speaker notes: ${language}.`,
    `Images available: ${images}.`,
    opts.notebook
      ? 'The notes below come from one notebook; each starts with its title as a level-1 heading. Build one coherent deck across them.'
      : '',
    source.truncated ? 'Long notes were shortened; parts marked […] are omitted.' : '',
    '',
    'NOTES',
    '<<<',
    source.text,
    '>>>',
    `Write the deck, speaker notes included, in ${language}.`,
  ]
    .filter((line) => line !== '')
    .join('\n')
}

export async function generateDeck(params: GenerateDeckParams): Promise<GenerateDeckResult> {
  const notes = await loadNotes(params)
  if (!notes.length) throw new DeckGenerationError('NO_SOURCE')

  const notebook = !params.noteIds?.length
  const source =
    notes.length === 1
      ? noteToSource(notes[0]!.content || '', { maxChars: 18_000 })
      : notesToSource(notes, {
          maxChars: 26_000,
          untitled: params.uiLang === 'en' ? 'Untitled' : 'Sans titre',
        })
  if (notes.length === 1 && notes[0]!.title?.trim()) {
    source.text = `# ${notes[0]!.title.trim()}\n\n${source.text}`
  }
  if (source.wordCount < 25) throw new DeckGenerationError('SOURCE_TOO_SHORT')

  const noteLang = notes.find((n) => n.language && LANGUAGE_NAMES[n.language])?.language ?? null
  const { deck, fixes } = await writeDeck(source, {
    intent: params.intent,
    noteLang,
    uiLang: params.uiLang,
    theme: params.theme,
    notebook,
  })

  const canvas = await saveDeck(params.userId, deck, {
    sourceNoteIds: notes.map((n) => n.id),
    sourceNotebookId: params.sourceNotebookId ?? null,
  })
  return { canvasId: canvas.id, title: deck.title, slideCount: deck.slides.length, fixes }
}

/**
 * The model call and the checks, without any database access: source in, checked deck out.
 */
async function writeDeck(
  source: NoteSource,
  opts: {
    intent?: SlideIntent | null
    noteLang?: string | null
    uiLang?: 'fr' | 'en'
    theme?: string | null
    notebook?: boolean
  },
): Promise<{ deck: Deck; fixes: SlideFix[] }> {
  const intent = normalizeIntent(opts.intent)
  const noteLang = deckLanguage(source, opts.noteLang)
  const langCode = noteLang ?? opts.uiLang ?? 'fr'
  const language = noteLang ? LANGUAGE_NAMES[noteLang]! : 'the language the notes are written in'
  const notebook = !!opts.notebook
  const range = autoSlideRange(source.wordCount, notebook)
  const theme: SlideThemeId =
    resolveSlideTheme(opts.theme) ??
    (intent.purpose === 'course' || intent.audience === 'student' ? 'craie' : 'papier')

  const config = await getSystemConfig()
  const model = getSlidesProvider(config).getModel()
  const draft = await generateJson({
    model,
    system: SYSTEM_PROMPT,
    prompt: buildPrompt({ source, intent, language, range, notebook }),
    schema: deckDraftSchema,
    temperature: 0.4,
    maxOutputTokens: 8_000,
  })

  const result = normalizeDeck(draft, {
    sourceText: source.text,
    images: source.images,
    theme,
    lang: langCode,
    // Auto length is a target, not a hard limit: one extra slide beats cutting content.
    maxSlides: intent.slideCount ?? range.max + 1,
  })
  if (!deckHasSubstance(result.deck)) throw new DeckGenerationError('EMPTY_DECK')
  return result
}

/** Canvas payload for a deck: the spec is the source of truth, the HTML is a cache of it. */
export function deckCanvasData(deck: Deck, extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    ...extra,
    type: 'slides',
    version: 2,
    title: deck.title,
    theme: deck.theme,
    slideCount: deck.slides.length,
    html: renderDeckHtml(deck),
    spec: deck,
  })
}

export async function saveDeck(
  userId: string,
  deck: Deck,
  source: { sourceNoteIds?: string[]; sourceNotebookId?: string | null } = {},
) {
  return prisma.canvas.create({
    data: {
      name: deck.title || 'Presentation',
      data: deckCanvasData(deck, source),
      userId,
    },
  })
}
