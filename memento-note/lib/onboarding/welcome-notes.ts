import 'server-only'
import prisma from '@/lib/prisma'
import type { SupportedLanguage } from '@/lib/i18n/languages'
import { getTranslationValue, loadTranslations } from '@/lib/i18n/load-translations'

export const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export const list = (items: string[]) =>
  `<ul>${items.map((item) => `<li><p>${escapeHtml(item)}</p></li>`).join('')}</ul>`

/** The three notes, in the order they are read. Their texts are under `welcomeNotes` in the locales. */
export async function welcomeNotes(language: SupportedLanguage) {
  const translations = await loadTranslations(language)
  const t = (key: string) => getTranslationValue(translations, key)
  // The notes name the menus as the interface does.
  const withMenus = (key: string) =>
    t(key)
      .replace('{settings}', t('nav.settings'))
      .replace('{data}', t('dataManagement.title'))
      .replace('{trash}', t('sidebar.trash'))

  return {
    notebook: t('welcomeNotes.notebook'),
    notes: [
      {
        title: t('welcomeNotes.startTitle'),
        content:
          `<p>${escapeHtml(t('welcomeNotes.startIntro'))}</p>` +
          list([
            t('welcomeNotes.startWrite'),
            withMenus('welcomeNotes.startImport'),
            t('welcomeNotes.startNotebook'),
          ]) +
          `<p>${escapeHtml(t('welcomeNotes.startOutro'))}</p>`,
      },
      {
        title: t('welcomeNotes.writeTitle'),
        content: list([
          t('welcomeNotes.writeSave'),
          t('onboarding.hint_slash_desc'),
          t('onboarding.hint_links_desc'),
        ]),
      },
      {
        title: t('welcomeNotes.findTitle'),
        content: list([
          t('welcomeNotes.findSearch'),
          t('welcomeNotes.findMeaning'),
          withMenus('welcomeNotes.findTrash'),
        ]),
      },
    ],
  }
}

/**
 * Gives a new account a "First steps" notebook with three short notes, once. An account that
 * already holds notes or notebooks is left alone. Never throws: the page opens without them.
 */
export async function ensureWelcomeNotes(
  userId: string,
  language: SupportedLanguage,
): Promise<void> {
  try {
    const { notebook, notes } = await welcomeNotes(language)
    await prisma.$transaction(async (tx) => {
      // Two pages opened at once wait here for each other: only the first one gets a row.
      const { count } = await tx.user.updateMany({
        where: {
          id: userId,
          onboardingStep: 0,
          onboardingCompleted: false,
          notes: { none: {} },
          notebooks: { none: {} },
        },
        data: { onboardingStep: 1 },
      })
      if (count === 0) return

      const { id: notebookId } = await tx.notebook.create({
        data: { userId, name: notebook, icon: '📁', color: '#3B82F6', order: 0 },
        select: { id: true },
      })
      const now = Date.now()
      await tx.note.createMany({
        data: notes.map((note, i) => {
          // Lists show the most recent note first: the first one to read is the most recent.
          const date = new Date(now - i * 1000)
          return {
            ...note,
            userId,
            notebookId,
            order: i,
            createdAt: date,
            updatedAt: date,
            contentUpdatedAt: date,
          }
        }),
      })
    })
  } catch (error) {
    console.error('[onboarding] welcome notes not added:', error)
  }
}
