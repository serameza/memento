/**
 * LLM generation for interactive pages — split into short calls:
 *  1. generatePagePlan    → hero, short lead and the list of sections, each with the facts it OWNS
 *  2. generatePageSection → the blocks of ONE section (run in parallel by the client)
 *
 * Every section call receives the whole plan, so it knows what the others cover and does not
 * repeat them. What the model returns is repaired in shape (normalize), validated, then run
 * through the grounding gates (figures and claims must be traceable to the note).
 */

import { generateText } from 'ai'
import { noteToSource } from '@/lib/ai/note-source'
import { z } from 'zod'
import type { AIProvider } from '@/lib/ai/types'
import { cleanAIJsonResponse } from '@/lib/ai/utils/clean-ai-response'
import { extractSourceAssets } from '@/lib/ai/services/slide-source-assets'
import { anyCatalogSimMatches, gateSection } from '@/lib/ai/services/interactive-page-gates'
import {
  INTERACTIVE_DEMO_SCHEMA_VERSION,
  PATTERN_IDS,
  PANEL_TYPES,
  INTENT_IDS,
} from '@/lib/interactive-demo'
import {
  CALLOUT_KINDS,
  INTERACTIVE_PAGE_CAPS,
  LEARNING_CAPS,
  finalizeInteractivePage,
  validateInteractivePage,
  type PageSection,
  type PageValidationIssue,
} from '@/lib/interactive-page'
import { normalizeSectionCandidate } from '@/lib/interactive-page/normalize'
import { catalogForPrompt } from '@/lib/simulators'
import thermoFixture from '@/lib/interactive-page/fixtures/thermo-page.json'

const MAX_ATTEMPTS = 2

// ── Shared helpers ───────────────────────────────────────────────────────────

/** Note → structured Markdown (headings, lists, tables, $…$ formulas kept). */
function stripToPlain(html: string): string {
  return noteToSource(html, { maxChars: 12_000 }).text
}

/**
 * Models write LaTeX in JSON strings with single backslashes (\frac, \times, \Omega…).
 * Valid JSON needs them doubled — and \t \f \b \n \r would silently become control characters.
 */
const LATEX_COMMAND_RE =
  /(?<!\\)\\(?=(?:times|frac|dfrac|tfrac|text|textbf|mathrm|mathbf|mathit|cdot|approx|neq|leq|geq|le|ge|ne|nu|nabla|beta|theta|rho|rightarrow|Rightarrow|to|right|left|sqrt|sum|int|infty|pm|Omega|omega|Delta|delta|alpha|gamma|lambda|mu|pi|sigma|tau|phi|eta|epsilon|ldots|dots|cdots|circ|operatorname|quad|qquad|sim|propto|div|degree|deg|bar|vec|hat|overline|underline|binom|lim|log|ln|exp|sin|cos|tan)(?![A-Za-z]))/g

export function repairJsonBackslashes(raw: string): string {
  return raw.replace(LATEX_COMMAND_RE, '\\\\')
}

function extractJsonObject(raw: string): unknown | null {
  if (!raw) return null
  const cleaned = repairJsonBackslashes(cleanAIJsonResponse(raw))
  const tryParse = (s: string): unknown | null => {
    try {
      return JSON.parse(s)
    } catch {
      try {
        // last resort: any backslash that is not a valid JSON escape is a literal backslash
        return JSON.parse(s.replace(/\\(?!["\\/bfnrtu])/g, '\\\\'))
      } catch {
        return null
      }
    }
  }
  const stripTrailingCommas = (s: string) => s.replace(/,\s*([}\]])/g, '$1')

  let parsed = tryParse(cleaned) ?? tryParse(stripTrailingCommas(cleaned))
  if (parsed) return parsed

  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fence?.[1]?.trim() ?? cleaned
  parsed = tryParse(candidate) ?? tryParse(stripTrailingCommas(candidate))
  if (parsed) return parsed

  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start >= 0 && end > start) {
    const slice = candidate.slice(start, end + 1)
    parsed = tryParse(slice) ?? tryParse(stripTrailingCommas(slice))
    if (parsed) return parsed
  }
  return null
}

function assetsBlock(assets: ReturnType<typeof extractSourceAssets>): string {
  let msg = ''
  if (assets.formulas.length) {
    msg += `\nFORMULES_EXTRAITES (réutilise telles quelles en $...$ — KaTeX inline):\n`
    msg += assets.formulas
      .slice(0, 14)
      .map((f, i) => `${i + 1}. ${f}`)
      .join('\n')
    msg += '\n'
  }
  if (assets.numbers.length) {
    msg += `\nDONNEES_NUMERIQUES (les seuls chiffres autorisés dans stats/chart/table — n'en invente aucun):\n${JSON.stringify(assets.numbers.slice(0, 14))}\n`
  }
  return msg
}

// ── Golden demo examples (from the hand-crafted thermo fixture) ─────────────

type FixtureDemoBlock = { type: string; demo: unknown }

function fixtureDemo(panelType: string): string | null {
  for (const section of thermoFixture.sections) {
    for (const block of section.blocks as FixtureDemoBlock[]) {
      if (block.type !== 'demo') continue
      const demo = block.demo as {
        scene?: { panels?: { type: string }[] }
      }
      const panels = demo?.scene?.panels ?? []
      if (panels.some((p) => p.type === panelType)) {
        return JSON.stringify(block.demo)
      }
    }
  }
  return null
}

// ── 1. Page plan ─────────────────────────────────────────────────────────────

export const PLAN_KINDS = [
  'none',
  'steps',
  'svg-scene',
  'chart',
  'heatmap-matrix',
  'simulation',
  'quiz',
  'flashcards',
  'exercise',
  'checklist',
  'timeline',
] as const
type PagePlanDemoKind = (typeof PLAN_KINDS)[number]

const planSectionSchema = z.object({
  title: z.string().min(1),
  goal: z.string().min(1),
  /** The facts / figures / terms of the note that THIS section owns (nobody else says them). */
  covers: z.array(z.string()).nullish(),
  demoKind: z.enum(PLAN_KINDS),
  demoGoal: z.string().nullish(),
})

const pagePlanSchema = z.object({
  heroTitle: z.string().min(1),
  heroSubtitle: z.string().nullish(),
  overviewLead: z.string().min(1),
  overviewCards: z
    .array(
      z.object({
        badge: z.string().min(1),
        title: z.string().min(1),
        body: z.string().min(1),
        intent: z.unknown().optional(),
      }),
    )
    .max(INTERACTIVE_PAGE_CAPS.maxOverviewCards)
    .nullish(),
  sections: z.array(planSectionSchema).min(2).max(5),
})

type PagePlanSection = z.infer<typeof planSectionSchema>
type PagePlan = z.infer<typeof pagePlanSchema>

type GeneratePagePlanResult =
  | { ok: true; plan: PagePlan; attempts: number }
  | { ok: false; error: string; reason?: string; attempts: number }

function buildPlanSystemPrompt(lang: string, catalogRelevant: boolean): string {
  return `You design an INTERACTIVE page from a note. The reader does not just read: they manipulate (sliders), test themselves (quiz, flashcards, exercises with hidden solutions), tick (checklists) and follow (timelines, charts built from real data). Audience: consultants, trainers, coaches, students and teachers who publish their notes.
You output ONLY the PLAN as one JSON object — the content of each section is generated later, one call per section.

OUTPUT: a single JSON object only. No markdown fences. No commentary. No <think> blocks.

SCHEMA:
{
  "heroTitle": string,       // the SUBJECT of the note, specific (never "Page interactive")
  "heroSubtitle": string,    // one sentence, standalone
  "overviewLead": string,    // the central idea in 1–2 sentences MAX. No figure that a section will also show.
  "overviewCards": [ { "badge": string, "title": string, "body": string, "intent?": ${JSON.stringify(INTENT_IDS)} } ],  // 0–${INTERACTIVE_PAGE_CAPS.maxOverviewCards}. See rule 5. Usually []
  "sections": [ {
    "title": string,
    "goal": string,                 // what the reader gets from this section, 1 sentence
    "covers": string[],             // 2–6 short items: the facts, figures, terms, quotes of the note that ONLY this section develops
    "demoKind": ${JSON.stringify(PLAN_KINDS)},
    "demoGoal?": string             // what the interactive block must show / ask (used by the next call)
  } ]   // 2–5 sections
}

RULES
1. Everything comes from the note. Never invent a fact, figure, name or example.
2. COVERAGE: 3–4 sections for a normal note (2 for a very short one, 5 only for a long, dense one). Follow the note's own structure and vocabulary for titles. Each fact of the note belongs to ONE section ("covers" never overlap).
3. If the note is NOT suited to an interactive page (a shopping list, a few lines, a diary entry with nothing to learn or manipulate), return { "error": "unsuitable_content", "reason": "…short, in ${lang}…" } instead.
4. CHOOSE demoKind PER SECTION by what the content calls for — an interactive block must let the reader DO something or see REAL data:
   - formulas/relations with numbers and parameters (U = R × I, P = R × I², η = 1 − Tc/Th, a rate, a cost model, series/parallel, a dosage…) → "simulation" (the reader moves sliders). A note containing such a formula MUST get one "simulation" section${catalogRelevant ? '' : ' (a "generic-formula" simulator built from the note\'s own formula)'}.
   - real equation derivation (algebra, calculus: each line follows from the previous) → "steps". NEVER for a list, a procedure, a timeline or a plan of action.
   - learning content (course, workshop, training, procedure, coaching session, lecture notes, how-to) → the page MUST include reader-interactive sections: "quiz" (questions on the note's key points) and/or "flashcards" (terms ↔ definitions, or key ideas); "exercise" when the note contains an exercise, a worked problem or a case to practise; "checklist" when the note has actions, next steps, commitments, criteria or a procedure to follow; "timeline" when it has a chronology, phases or dated sessions. Put quiz/flashcards in a final section about retaining (title in ${lang}, e.g. "Pour retenir" / "Test yourself").
   - ≥ 2 comparable numbers written in the note (before/after, groups, scores…) → "chart" (real values only).
   - a process, a cause→effect chain, a cycle with 3–8 real named elements → "svg-scene".
   - a matrix of values written in the note → "heatmap-matrix" (rare).
   - otherwise "none" (prose, callouts, table, stats are always available).
   One interactive block per section. At most ONE "quiz" section and ONE "flashcards" section in the whole plan, placed LAST (the reader has been through the material first); never both in the same section. At most 2 sections with "svg-scene"/"chart"/"heatmap-matrix", at most 1 "steps". At most ONE "checklist" and ONE "timeline" in the plan, never listing the same items (a commitment list is a checklist OR a timeline, not both); never a table that restates a checklist.
5. overviewCards: only if you can write 2–4 takeaways that add something the sections do not (the decision taken, the number to remember, the quote, the main risk). Cards must NOT restate the section titles. When in doubt: [].
6. Language of ALL strings = "${lang}" (the note's language). No colors.`
}

export async function generatePagePlan(input: {
  content: string
  lang?: string
  provider: AIProvider
}): Promise<GeneratePagePlanResult> {
  const lang = input.lang || 'en'
  const assets = extractSourceAssets(input.content)
  const plain = stripToPlain(input.content).slice(0, 9000)
  const system = buildPlanSystemPrompt(lang, anyCatalogSimMatches(plain))
  const model = input.provider.getModel()

  let lastError = 'unknown'
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let user = `Plan the interactive page for THIS note.

NOTE_START
${plain}
NOTE_END
${assetsBlock(assets)}`
    if (attempt > 1) {
      user += `\nPREVIOUS_ANSWER_INVALID: ${lastError}\nReturn a corrected FULL JSON object matching the schema exactly.`
    }

    const { text: raw } = await generateText({
      model,
      system,
      prompt: user,
      temperature: attempt === 1 ? 0.3 : 0.1,
    })

    const parsed = extractJsonObject(raw)
    if (!parsed) {
      lastError = 'Model did not return parseable JSON'
      console.warn('[interactive-page/plan] unparseable JSON', raw.slice(0, 300))
      continue
    }

    const refusal = parsed as { error?: string; reason?: string }
    if (refusal?.error === 'unsuitable_content') {
      return {
        ok: false,
        error: 'unsuitable_content',
        reason: refusal.reason,
        attempts: attempt,
      }
    }

    const result = pagePlanSchema.safeParse(parsed)
    if (result.success) {
      return { ok: true, plan: result.data, attempts: attempt }
    }
    lastError = result.error.issues
      .slice(0, 6)
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join(' | ')
    console.warn('[interactive-page/plan] schema failed', lastError)
  }

  return { ok: false, error: 'plan_failed', reason: lastError, attempts: MAX_ATTEMPTS }
}

// ── 2. Section generation ────────────────────────────────────────────────────

type GeneratePageSectionInput = {
  content: string
  lang?: string
  provider: AIProvider
  pageTitle: string
  sectionId: string
  section: PagePlanSection
  /** The whole plan: every section's title / goal / covers, so this one never repeats the others. */
  outline?: { title: string; goal: string; covers?: string[] | null }[]
  /** Position of this section in the outline (0-based). */
  index?: number
}

type GeneratePageSectionResult =
  | { ok: true; section: PageSection; attempts: number }
  | { ok: false; issues?: PageValidationIssue[]; error?: string; attempts: number }

const SECTION_NARRATION_RULES = `NARRATION des démos (champ "speak"):
- 1–2 phrases, 25 mots max, une seule idée par étape. Voix off de prof, jamais de description mécanique.
- Jamais annoter ce qu'on pointTo dans la même étape. Chaque élément de la scène est désigné au moins une fois dans l'acte.
- Étape finale d'acte : reveal ["*"] (tout le schéma visible à la fin).
- Un svg-scene : 3 à 8 nœuds, TOUS issus de la note (jamais de nœud décoratif ou de remplissage), arêtes entre nœuds existants uniquement.
- Un chart : valeurs numériques écrites dans la note, avec "categories" (libellé de chaque valeur) et "unit" (ex. "%").`

function buildSectionSystemPrompt(
  lang: string,
  hasMath: boolean,
  catalogRelevant: boolean,
): string {
  return `You write ONE section of an interactive page built from a note. The reader manipulates, tests themselves and ticks things off; they do not just read. Audience: consultants, trainers, coaches, students, teachers.

OUTPUT: a single JSON object only. No markdown fences. No commentary. No <think> blocks.
{ "title": string, "blocks": [ Block, ... ] }   // 2–6 blocks

NON-NEGOTIABLE
1. EVERYTHING COMES FROM THE NOTE. No invented fact, figure, date, name, cause, example or quote. Rephrase freely; add nothing. A quote from the note stays VERBATIM, with its author (markdown blockquote "> « … » — Name" in a prose block). If the note says little on a point, write less.
2. NO REPETITION. You receive the whole PAGE_OUTLINE: write ONLY what THIS section covers. Do not recap the topic, do not re-introduce the context, do not restate what other sections cover, never open with an overview sentence. A figure appears in at most one "stats" block of the page, and only if it is in this section's "covers".
3. MATH: every formula/quantity inside TEXT fields (title, caption, label, table cell, narration, choices…) is written inline between $…$ (KaTeX), e.g. $R = 100\\,\\Omega$, $I = 0{,}2\\,\\mathrm{A}$. No LaTeX outside dollars. Display formulas go in "formula" blocks (tex WITHOUT dollars).
4. JSON strings: write every LaTeX backslash DOUBLED (\\\\frac, \\\\times, \\\\Omega) so the JSON stays valid.
5. Language of ALL strings = "${lang}". No colors (hex/rgb) anywhere — intents only.
6. A block must teach or let the reader do something. Never decorative. When in doubt: prose.

BLOCKS (discriminated by "type")
- { "type": "prose", "md": string }                                     // light markdown + $math$; short paragraphs, lists welcome
- { "type": "formula", "tex": string, "caption?": string }              // KaTeX block, no $ delimiters
- { "type": "callout", "kind": ${JSON.stringify(CALLOUT_KINDS)}, "title?": string, "md": string }   // adds something (a definition, a warning, a tip, a quote) — never a recap of the paragraph above
- { "type": "stats", "items": [{ "value": string, "label": string, "intent?": IntentId }] }   // 2–5, figures WRITTEN in the note only. Only the figures that carry the message (results, measures, targets) — never a date, a duration or a headcount that is mere context. A figure shown in a chart is not repeated here.
- { "type": "table", "columns": string[], "rows": string[][], "caption?": string }            // every row.length === columns.length; data of the note only
- { "type": "chart", "payload": { "chartType": "bar"|"line"|"area", "categories": string[], "unit?": string, "series": [{ "id": string, "label?": string, "values": number[], "intent?": IntentId }] }, "caption?": string }   // values = numbers WRITTEN in the note ("40 %" → 40, unit "%"), ≥ 2 values, one category per value
- { "type": "quiz", "title?": string, "questions": [{ "q": string, "choices": string[], "answer": number[], "explanation": string }] }
    // ${LEARNING_CAPS.minQuestions}–${LEARNING_CAPS.maxQuestions} questions, ${LEARNING_CAPS.minChoices}–${LEARNING_CAPS.maxChoices} choices (3–4 ideal), "answer" = 0-based indices of the right choice(s) (several ⇒ multiple answers). The RIGHT answer and the explanation come from the note. Wrong choices: build them from OTHER items of the note (another cause, another figure, another step) or from the plain opposite — never an absurd or invented claim. Vary the position of the right answer. Test understanding of the key points, not trivia.
- { "type": "flashcards", "title?": string, "cards": [{ "front": string, "back": string }] }   // front = a self-contained question or term ("Concept n°1" is not a front)   // ${LEARNING_CAPS.minCards}–${LEARNING_CAPS.maxCards} cards: term ↔ definition, question ↔ answer, concept ↔ meaning — as the note states them
- { "type": "exercise", "title?": string, "statement": string, "hint?": string, "solution": string }   // statement and solution in markdown+$math$. Based on an exercise/example/case of the note. If the note gives the answer, use it; otherwise solve it ONLY from the note's data, showing the steps.
- { "type": "checklist", "title?": string, "items": string[] }    // ${LEARNING_CAPS.minChecklistItems}–${LEARNING_CAPS.maxChecklistItems} concrete actions/criteria/steps from the note, short, imperative or factual, in the note's order
- { "type": "timeline", "title?": string, "items": [{ "when?": string, "title": string, "body?": string }] }   // chronology/phases/sessions of the note, in order; "when" only if the note gives it (J+3, "March", "Week 2")
- { "type": "steps", "title?": string, "steps": [{ "tex": string, "rule?": string, "speak?": string }] }   // ONLY a derivation of EQUATIONS: each "tex" is an equation state following from the previous one (U = R \\times I → U = 100 \\times 0{,}2 → U = 20\\,\\mathrm{V}), "rule" = the transformation. FORBIDDEN for lists, procedures, timelines, plans, text — use timeline/checklist/prose. Never wrap sentences in \\text{} to fit it.
- { "type": "sim", "sim": SimRef, "caption?": string }            // sliders; see SIMULATORS
- { "type": "demo", "demo": InteractiveDemoV1, "caption?": string }   // narrated Play/Step scene; see DEMOS. Rare.
IntentId: ${JSON.stringify(INTENT_IDS)}

SIMULATORS (the reader moves sliders and sees results change)
${catalogRelevant ? `(A) CATALOG simulator, ONLY if the note is about its subject: { "simId": "<id>", "title?": string, "preset?": { "<paramId>": number }, "disclaimer?": string }\n${catalogForPrompt(lang)}\n(B) otherwise (and in every other case):` : 'Use:'} GENERIC formula simulator:
{ "simId": "generic-formula", "title": string, "intro?": string,
  "params": [{ "id", "symbol", "label", "min", "max", "step", "defaultValue", "unit?", "intent?" }],   // 1–4 sliders, ids = [A-Za-z_][A-Za-z0-9_]*
  "computed": [{ "id", "symbol", "label", "expr", "unit?", "intent?" }],                                // 1–6 results, can chain
  "visual": { "kind": "gauges" } | { "kind": "curve", "xParamId": string, "expr": string, "xLabel?": string, "yLabel?": string },
  "disclaimer?": string }
  - "symbol" is the quantity's symbol as KaTeX WITHOUT dollars: "U", "R_1", "P", "\\eta".
  - "expr" uses plain math over param/computed ids: + - * / ^ % ( ), functions sqrt abs exp ln log round min max, constants pi e. Example: U = R*I ; P = R*I^2 ; 1/(1/R1 + 1/R2).
  - The expressions REPRODUCE the formulas of the note exactly. "defaultValue" = the values of the note's worked example, so the initial results match the note (R=100, I=0,2 → U=20, P=4). min/max wide enough to explore (e.g. R 10–1000 Ω), "step" sensible.
  - "unit" plain text ("V", "A", "Ω", "W", "%"). With "curve": "expr" is the y-value as a function of the xParamId param (plus others).
  - 2–4 params, 2–4 results are ideal (e.g. U, P from R and I). One simulator per formula family.

DEMOS (use only when a chart or diagram built step by step from REAL data of the note teaches better than a static block)
InteractiveDemoV1 (schemaVersion ${INTERACTIVE_DEMO_SCHEMA_VERSION}):
{ "schemaVersion": 1, "id": "demo.<slug>", "lang": "${lang}", "disclaimer?": string,
  "scene": { "id": string, "panels": [Panel] },
  "acts": [ { "id": "a1", "title?": string, "pattern?": Pattern, "steps": [Step] } ] }
Panel types: ${PANEL_TYPES.join(', ')} (max 2 panels). Patterns: ${PATTERN_IDS.join(', ')}
Step: { "id": "a1.s1", "speak": string, "pattern?", "pointTo?": string[], "reveal?": [{"ids": string[], "scope": "transient|act|scene"}], "annotate?": [...] }
Panel chart payload: { "chartType", "categories": string[], "unit?": string, "series": [{ "id", "label?", "values": number[] }] }  (series ids are what steps point to/reveal)
Panel svg-scene payload: { "nodes": [{ "id", "label": string, "intent?" }], "edges": [{ "id", "from", "to", "style?", "intent?" }] } — edges join EXISTING node ids. Cause→effect diagrams: causes first, effect last. Not for circuits, equations or anything better served by a simulator/steps.
${SECTION_NARRATION_RULES}

MÉCANIQUE (the validator rejects otherwise): unique semantic ids; blocks per section ≤ ${INTERACTIVE_PAGE_CAPS.maxBlocksPerSection}; every pointTo/reveal/annotate reference is an id of the active scene.
${hasMath ? 'STEM: reuse FORMULES_EXTRAITES verbatim.' : ''}`
}

function kindInstruction(section: PagePlanSection): string {
  const goal = section.demoGoal || section.goal
  switch (section.demoKind) {
    case 'steps':
      return `REQUIRED: ONE "steps" block — the derivation of this section's key result, real equations from the note, each chained to the previous, a short "rule" per step. GOAL: ${goal}`
    case 'simulation':
      return `REQUIRED: ONE "sim" block (generic-formula unless a catalogue simulator really matches the subject): sliders on the note's quantities, results that reproduce the note's formulas, defaults = the note's worked example. Add a short prose before it explaining what to try. GOAL: ${goal}`
    case 'quiz':
      return `REQUIRED: ONE "quiz" block of 3–5 questions on the note's key points (right answers from the note, each with an explanation). A one-line prose intro at most. GOAL: ${goal}`
    case 'flashcards':
      return `REQUIRED: ONE "flashcards" block (5–10 cards) with the note's terms/ideas and their meaning as the note states them. GOAL: ${goal}`
    case 'exercise':
      return `REQUIRED: ONE "exercise" block (statement + hint? + solution hidden from the reader until they ask), from the exercise/example/case of the note. GOAL: ${goal}`
    case 'checklist':
      return `REQUIRED: ONE "checklist" block with the note's actions / criteria / steps / commitments, as short items. GOAL: ${goal}`
    case 'timeline':
      return `REQUIRED: ONE "timeline" block with the note's chronology, phases or sessions in order. GOAL: ${goal}`
    case 'chart':
      return `REQUIRED: ONE "chart" block (or a "demo" with a chart panel built act by act) with the note's real numbers, categories and unit. GOAL: ${goal}`
    case 'svg-scene':
      return `REQUIRED: ONE "demo" block with an svg-scene (3–8 real nodes, edges between them, closing step reveals all). GOAL: ${goal}`
    case 'heatmap-matrix':
      return `REQUIRED: ONE "demo" block with a heatmap-matrix of the matrix-shaped data of the note. GOAL: ${goal}`
    default:
      return `NO sim/demo/steps/chart block for this section — prose, callouts, table, stats, formula only (and a checklist/timeline if the content is exactly that).`
  }
}

function buildSectionUserPrompt(
  input: GeneratePageSectionInput,
  assets: ReturnType<typeof extractSourceAssets>,
  opts?: { issues?: PageValidationIssue[]; previousJson?: string },
): string {
  const plain = stripToPlain(input.content).slice(0, 9000)
  const { section } = input
  const outline = (input.outline ?? [])
    .map(
      (s, i) =>
        `${i + 1}. ${s.title} — ${s.goal}${s.covers?.length ? ` [covers: ${s.covers.join(' ; ')}]` : ''}`,
    )
    .join('\n')
  let msg = `PAGE_TITLE: ${input.pageTitle}

PAGE_OUTLINE (all sections of the page — you write section ${(input.index ?? 0) + 1} ONLY):
${outline || '(single section)'}

YOUR SECTION: "${section.title}"
GOAL: ${section.goal}
COVERS (yours alone): ${(section.covers ?? []).join(' ; ') || '(see goal)'}
${kindInstruction(section)}

NOTE_START
${plain}
NOTE_END
${assetsBlock(assets)}`

  if (section.demoKind === 'heatmap-matrix' || section.demoKind === 'svg-scene') {
    const golden = fixtureDemo(section.demoKind)
    if (golden) {
      msg += `\nEXEMPLE_DE_FORME (structure et qualité de narration — le CONTENU doit venir de CETTE note uniquement):\n${golden}\n`
    }
  }

  msg += `\nWrite the section now (2–6 blocks). Remember: nothing that is not in the note, nothing that another section covers.`

  if (opts?.issues?.length) {
    msg += `\n\nPREVIOUS_JSON_FAILED_CHECKS. Fix ALL issues and return a corrected FULL JSON.\n`
    msg += opts.issues
      .slice(0, 12)
      .map((i) => `- [${i.code}] ${i.path}: ${i.message}`)
      .join('\n')
  }
  if (opts?.previousJson) {
    msg += `\n\nPREVIOUS_JSON_START\n${opts.previousJson.slice(0, 10000)}\nPREVIOUS_JSON_END`
  }
  return msg
}

/** Section candidate → repaired in shape, validated, derivations that are not math converted. */
function validateSectionCandidate(
  candidate: unknown,
  sectionId: string,
  lang: string,
): { ok: true; section: PageSection } | { ok: false; issues: PageValidationIssue[] } {
  const section = normalizeSectionCandidate(candidate)
  if (!section) {
    return {
      ok: false,
      issues: [
        {
          code: 'normalize_failed',
          path: '',
          message: 'Section has no usable block (every block was empty or invalid)',
        },
      ],
    }
  }
  const wrapped = {
    schemaVersion: 1,
    id: 'page.section-check',
    lang,
    hero: { title: 'Section check' },
    sections: [{ ...section, id: 's1' }],
  }
  const result = validateInteractivePage(wrapped)
  if (!result.ok) return { ok: false, issues: result.issues }
  // converts steps that are not equations, drops unreadable demos
  const finalized = finalizeInteractivePage(result.page).page
  const out = finalized.sections[0]
  if (!out) {
    return {
      ok: false,
      issues: [
        {
          code: 'section_empty',
          path: '',
          message: 'Nothing readable left in the section after checks',
        },
      ],
    }
  }
  return { ok: true, section: { ...out, id: sectionId } }
}

const REQUIRED_BLOCK: Partial<Record<PagePlanDemoKind, string[]>> = {
  steps: ['steps'],
  simulation: ['sim'],
  quiz: ['quiz'],
  flashcards: ['flashcards'],
  exercise: ['exercise'],
  checklist: ['checklist'],
  timeline: ['timeline'],
  chart: ['chart', 'demo'],
  'svg-scene': ['demo'],
  'heatmap-matrix': ['demo'],
}

export async function generatePageSection(
  input: GeneratePageSectionInput,
): Promise<GeneratePageSectionResult> {
  const lang = input.lang || 'en'
  const assets = extractSourceAssets(input.content)
  const sourceText = stripToPlain(input.content)
  const system = buildSectionSystemPrompt(
    lang,
    assets.hasMath || assets.formulas.length > 0,
    anyCatalogSimMatches(sourceText),
  )
  const model = input.provider.getModel()

  let lastIssues: PageValidationIssue[] = []
  let lastRaw = ''
  let lastNormalizedJson = ''
  /** Best section so far (grounded, valid) in case the last attempt is not perfect. */
  let fallback: PageSection | null = null

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const user = buildSectionUserPrompt(input, assets, {
      issues: attempt > 1 ? lastIssues : undefined,
      previousJson: attempt > 1 ? lastNormalizedJson || lastRaw : undefined,
    })

    const { text: raw } = await generateText({
      model,
      system,
      prompt: user,
      temperature: attempt === 1 ? 0.3 : 0.1,
    })
    lastRaw = raw

    const parsed = extractJsonObject(raw)
    if (!parsed) {
      lastIssues = [
        { code: 'invalid_json', path: '', message: 'Model did not return parseable JSON' },
      ]
      console.warn(
        `[interactive-page/section ${input.sectionId}] attempt ${attempt}: unparseable JSON`,
        raw.slice(0, 300),
      )
      continue
    }
    lastNormalizedJson = JSON.stringify(parsed)

    const result = validateSectionCandidate(parsed, input.sectionId, lang)
    if (!result.ok) {
      lastIssues = result.issues
      console.warn(
        `[interactive-page/section ${input.sectionId}] attempt ${attempt}: validation failed`,
        result.issues.slice(0, 8),
      )
      continue
    }

    const gate = gateSection(result.section, sourceText)
    const issues = [...gate.issues]
    const wanted = REQUIRED_BLOCK[input.section.demoKind]
    if (wanted && !gate.section.blocks.some((b) => wanted.includes(b.type))) {
      issues.push({
        code: 'missing_required_block',
        path: 'blocks',
        message: `The section must contain a "${wanted[0]}" block (planned interactive block) built from the note.`,
      })
    }
    if (gate.section.blocks.length > 0) fallback = gate.section
    if (!issues.length) {
      return { ok: true, section: gate.section, attempts: attempt }
    }
    lastIssues = issues
    console.warn(
      `[interactive-page/section ${input.sectionId}] attempt ${attempt}: gate`,
      issues.slice(0, 6),
    )
  }

  // Out of attempts: keep what survived the grounding gate (nothing ungrounded ever ships).
  if (fallback) return { ok: true, section: fallback, attempts: MAX_ATTEMPTS }
  return { ok: false, issues: lastIssues, attempts: MAX_ATTEMPTS }
}
