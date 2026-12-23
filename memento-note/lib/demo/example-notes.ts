import 'server-only'
import { randomBytes } from 'node:crypto'
import type { SupportedLanguage } from '@/lib/i18n/languages'
import { getTranslationValue, loadTranslations } from '@/lib/i18n/load-translations'
import { escapeHtml, list, welcomeNotes } from '@/lib/onboarding/welcome-notes'

/** What the simulated AI proposes for a note (see simulated-ai.ts). */
export type Suggested = {
  titles: string[]
  labels: string[]
  /** Name of a notebook, titles of related notes. */
  notebook: string
  related: string[]
}
export type ExampleNote = {
  id: string
  title: string | null
  content: string
  labels: string[]
  /** Ids of the notes it links to. */
  links: string[]
  /** Address of its picture, in public/demo. */
  image?: string
  /** On a board: number of its column. */
  column?: number
  isPinned?: boolean
  hasReminder?: boolean
  suggested?: Suggested
}
export type ExampleNotebook = {
  name: string
  icon: string
  color: string
  view: 'list' | 'grid' | 'kanban'
  /** Field that makes the columns of a board. */
  status?: { name: string; options: string[] }
  notes: ExampleNote[]
}

/** Letters and digits only: `/n/<id>-<title>` stops at the first dash. */
const newId = () => randomBytes(12).toString('hex')

const paragraph = (text: string) => `<p>${escapeHtml(text)}</p>`
const steps = (items: string[]) =>
  list(items)
    .replace(/^<ul>/, '<ol>')
    .replace(/<\/ul>$/, '</ol>')
const callout = (text: string) =>
  `<div data-type="callout-block" data-callout-type="info">${paragraph(text)}</div>`
const formula = (latex: string) =>
  `<div data-type="math-equation" data-latex="${escapeHtml(latex)}">${escapeHtml(latex)}</div>`
const tasks = (items: Array<[text: string, done: boolean]>) =>
  `<ul data-type="taskList">${items
    .map(
      ([text, done]) =>
        `<li data-type="taskItem" data-checked="${done}"><label><input type="checkbox"${
          done ? ' checked="checked"' : ''
        }><span></span></label><div>${paragraph(text)}</div></li>`,
    )
    .join('')}</ul>`
const table = (head: string[], rows: string[][]) => {
  const row = (tag: 'th' | 'td', cells: string[]) =>
    `<tr>${cells.map((cell) => `<${tag}>${paragraph(cell)}</${tag}>`).join('')}</tr>`
  return `<table><tbody>${row('th', head)}${rows.map((cells) => row('td', cells)).join('')}</tbody></table>`
}

/**
 * The notes of a demo account: the welcome notes, then others from everyday life that show pictures,
 * links, tables, to-do lists, formulas, labels, a pinned note and a reminder, in notebooks displayed
 * as a list, a gallery or a board. The two of the inbox have no title: they show the suggestions.
 * Their texts are under `demoNotes` in the locales.
 */
export async function exampleNotes(
  language: SupportedLanguage,
): Promise<{ notebooks: ExampleNotebook[]; inbox: ExampleNote[] }> {
  const translations = await loadTranslations(language)
  const t = (key: string) => getTranslationValue(translations, key)
  const welcome = await welcomeNotes(language)

  const cake = { id: newId(), title: t('demoNotes.cakeTitle') }
  const photosynthesis = { id: newId(), title: t('demoNotes.photosynthesisTitle') }
  const respiration = { id: newId(), title: t('demoNotes.respirationTitle') }
  /** A sentence that ends with a link to another note. */
  const seeAlso = (text: string, target: { id: string; title: string }) =>
    `<p>${escapeHtml(text)} <a href="/home?openNote=${target.id}">${escapeHtml(target.title)}</a></p>`

  const lake = { id: newId(), title: t('demoNotes.lakeTitle') }
  const lisbon = { id: newId(), title: t('demoNotes.lisbonTitle') }
  const book = (name: string, column: number): ExampleNote => ({
    id: newId(),
    title: t(`demoNotes.${name}Title`),
    content: paragraph(t(`demoNotes.${name}Note`)),
    labels: [],
    links: [],
    column,
  })

  const notebooks: ExampleNotebook[] = [
    {
      name: welcome.notebook,
      icon: 'folder',
      color: 'indigo',
      view: 'list',
      notes: welcome.notes.map((note) => ({ ...note, id: newId(), labels: [], links: [] })),
    },
    // First gallery: the demo opens on it (first-page.ts), so each of its notes has a picture.
    {
      name: t('demoNotes.travel'),
      icon: 'flight_takeoff',
      color: 'ochre',
      view: 'grid',
      notes: [
        {
          ...lisbon,
          image: '/demo/lisbon.webp',
          labels: [t('demoNotes.labelFriends')],
          links: [],
          hasReminder: true,
          content:
            list([t('demoNotes.lisbonSaturday'), t('demoNotes.lisbonSunday')]) +
            callout(t('demoNotes.lisbonShoes')) +
            tasks([
              [t('demoNotes.lisbonTrain'), false],
              [t('demoNotes.lisbonHotel'), false],
            ]) +
            `<img src="/demo/funicular.webp" alt="${escapeHtml(t('demoNotes.lisbonFunicular'))}">`,
        },
        {
          ...lake,
          image: '/demo/mountain-lake.webp',
          labels: [],
          links: [],
          content:
            paragraph(t('demoNotes.lakeIntro')) +
            list([t('demoNotes.lakePicnic'), t('demoNotes.lakeSwim'), t('demoNotes.lakeAgain')]),
        },
        {
          id: newId(),
          title: t('demoNotes.seaTitle'),
          image: '/demo/seaside.webp',
          labels: [],
          links: [],
          content:
            paragraph(t('demoNotes.seaRental')) +
            list([t('demoNotes.seaBring'), t('demoNotes.seaMarket')]),
        },
      ],
    },
    {
      name: t('demoNotes.home'),
      icon: 'heart',
      color: 'clay',
      view: 'grid',
      notes: [
        {
          id: newId(),
          title: t('demoNotes.lunchTitle'),
          labels: [t('demoNotes.labelFriends')],
          links: [cake.id],
          content:
            paragraph(t('demoNotes.lunchIntro')) +
            list([t('demoNotes.lunchBooks'), t('demoNotes.lunchAgain')]) +
            seeAlso(t('demoNotes.lunchRecipe'), cake),
        },
        {
          ...cake,
          image: '/demo/lemon-cake.webp',
          labels: [t('demoNotes.labelRecipe')],
          links: [],
          content:
            paragraph(t('demoNotes.cakeIntro')) +
            list([
              t('demoNotes.cakeFlour'),
              t('demoNotes.cakeSugar'),
              t('demoNotes.cakeEggs'),
              t('demoNotes.cakeButter'),
              t('demoNotes.cakeLemons'),
            ]) +
            steps([t('demoNotes.cakeWhisk'), t('demoNotes.cakeMix'), t('demoNotes.cakeBake')]),
        },
        {
          id: newId(),
          title: t('demoNotes.kitchenTitle'),
          image: '/demo/kitchen.webp',
          labels: [t('demoNotes.labelBudget')],
          links: [],
          isPinned: true,
          content:
            paragraph(t('demoNotes.kitchenIntro')) +
            table(
              [t('demoNotes.kitchenItem'), t('demoNotes.kitchenCost')],
              [
                [t('demoNotes.kitchenDoors'), '1800'],
                [t('demoNotes.kitchenWorktop'), '1200'],
                [t('demoNotes.kitchenAppliances'), '2100'],
                [t('demoNotes.kitchenFitting'), '700'],
              ],
            ) +
            tasks([
              [t('demoNotes.kitchenMeasure'), true],
              [t('demoNotes.kitchenQuotes'), false],
              [t('demoNotes.kitchenHob'), false],
            ]),
        },
      ],
    },
    {
      name: t('demoNotes.studies'),
      icon: 'document',
      color: 'sage',
      view: 'list',
      notes: [
        {
          ...photosynthesis,
          image: '/demo/leaf.webp',
          labels: [t('demoNotes.labelBiology')],
          links: [respiration.id],
          content:
            paragraph(t('demoNotes.photosynthesisIntro')) +
            formula('6\\,CO_2 + 6\\,H_2O \\rightarrow C_6H_{12}O_6 + 6\\,O_2') +
            list([t('demoNotes.photosynthesisLight'), t('demoNotes.photosynthesisCalvin')]) +
            callout(t('demoNotes.photosynthesisReview')) +
            seeAlso(t('demoNotes.reverseReaction'), respiration),
        },
        {
          ...respiration,
          labels: [t('demoNotes.labelBiology')],
          links: [photosynthesis.id],
          content:
            paragraph(t('demoNotes.respirationIntro')) +
            formula('C_6H_{12}O_6 + 6\\,O_2 \\rightarrow 6\\,CO_2 + 6\\,H_2O') +
            paragraph(t('demoNotes.respirationWhere')) +
            seeAlso(t('demoNotes.reverseReaction'), photosynthesis),
        },
        {
          id: newId(),
          title: t('demoNotes.learningTitle'),
          labels: [],
          links: [photosynthesis.id],
          content:
            list([
              t('demoNotes.learningQuestions'),
              t('demoNotes.learningSessions'),
              t('demoNotes.learningExplain'),
            ]) + seeAlso(t('demoNotes.learningTry'), photosynthesis),
        },
      ],
    },
    {
      name: t('demoNotes.reading'),
      icon: 'book',
      color: 'plum',
      view: 'kanban',
      status: {
        name: t('structuredViews.wizard.fields.status.name'),
        options: t('structuredViews.wizard.fields.status.options').split('\n'),
      },
      notes: [book('prince', 0), book('quixote', 0), book('oldMan', 1), book('pride', 2)],
    },
  ]

  const inbox: ExampleNote[] = [
    {
      id: newId(),
      title: null,
      content: paragraph(t('demoNotes.houseText')),
      labels: [],
      links: [],
      suggested: {
        titles: [t('demoNotes.houseTitle'), t('demoNotes.houseRent'), t('demoNotes.houseAnswer')],
        labels: [t('demoNotes.labelFriends')],
        notebook: t('demoNotes.travel'),
        related: [lake.title, lisbon.title],
      },
    },
    {
      id: newId(),
      title: null,
      content: paragraph(t('demoNotes.soupText')),
      labels: [],
      links: [],
      suggested: {
        titles: [t('demoNotes.soupTitle'), t('demoNotes.soupWith'), t('demoNotes.soupPhone')],
        labels: [t('demoNotes.labelRecipe')],
        notebook: t('demoNotes.home'),
        related: [cake.title],
      },
    },
  ]

  return { notebooks, inbox }
}
