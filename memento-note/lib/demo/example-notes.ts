import 'server-only'
import { randomBytes } from 'node:crypto'
import type { SupportedLanguage } from '@/lib/i18n/languages'
import { getTranslationValue, loadTranslations } from '@/lib/i18n/load-translations'
import { escapeHtml, list, welcomeNotes } from '@/lib/onboarding/welcome-notes'

export type ExampleNote = {
  id: string
  title: string
  content: string
  labels: string[]
  /** Ids of the notes it links to. */
  links: string[]
  isPinned?: boolean
  hasReminder?: boolean
}
export type ExampleNotebook = { name: string; icon: string; color: string; notes: ExampleNote[] }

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
 * The ten notes of a demo account: the three welcome notes, then seven from everyday life that show
 * links, tables, to-do lists, formulas, labels, a pinned note and a reminder. Their texts are under
 * `demoNotes` in the locales.
 */
export async function exampleNotebooks(language: SupportedLanguage): Promise<ExampleNotebook[]> {
  const translations = await loadTranslations(language)
  const t = (key: string) => getTranslationValue(translations, key)
  const welcome = await welcomeNotes(language)

  const cake = { id: newId(), title: t('demoNotes.cakeTitle') }
  const photosynthesis = { id: newId(), title: t('demoNotes.photosynthesisTitle') }
  const respiration = { id: newId(), title: t('demoNotes.respirationTitle') }
  /** A sentence that ends with a link to another note. */
  const seeAlso = (text: string, target: { id: string; title: string }) =>
    `<p>${escapeHtml(text)} <a href="/home?openNote=${target.id}">${escapeHtml(target.title)}</a></p>`

  return [
    {
      name: welcome.notebook,
      icon: 'folder',
      color: 'indigo',
      notes: welcome.notes.map((note) => ({ ...note, id: newId(), labels: [], links: [] })),
    },
    {
      name: t('demoNotes.home'),
      icon: 'heart',
      color: 'clay',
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
      name: t('demoNotes.travel'),
      icon: 'flight_takeoff',
      color: 'ochre',
      notes: [
        {
          id: newId(),
          title: t('demoNotes.lisbonTitle'),
          labels: [t('demoNotes.labelFriends')],
          links: [],
          hasReminder: true,
          content:
            list([t('demoNotes.lisbonSaturday'), t('demoNotes.lisbonSunday')]) +
            callout(t('demoNotes.lisbonShoes')) +
            tasks([
              [t('demoNotes.lisbonTrain'), false],
              [t('demoNotes.lisbonHotel'), false],
            ]),
        },
      ],
    },
    {
      name: t('demoNotes.studies'),
      icon: 'book',
      color: 'sage',
      notes: [
        {
          ...photosynthesis,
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
  ]
}
