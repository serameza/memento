/**
 * Server-internal notification helpers. Kept outside 'use server' files so they are
 * never exposed as callable actions.
 */
import prisma from '@/lib/prisma'
import { languageOfUser } from '@/lib/i18n/detect-user-language'
import { getTranslationValue, loadTranslations } from '@/lib/i18n/load-translations'

/** Only same-app paths: the panel navigates to actionUrl with router.push. */
function isInternalPath(url: string | undefined): url is string {
  return !!url && url.startsWith('/') && !url.startsWith('//') && !url.includes('\\')
}

/** Create a notification for `data.userId`. Server-internal: callers own the user id. */
export async function createNotification(data: {
  userId: string
  type: string
  title: string
  message?: string
  actionUrl?: string
  relatedId?: string
}): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        userId: data.userId,
        type: data.type,
        title: data.title,
        message: data.message || null,
        actionUrl: isInternalPath(data.actionUrl) ? data.actionUrl : null,
        relatedId: data.relatedId || null,
      },
    })
  } catch (e) {
    console.error('[Notification] Failed to create:', e)
  }
}

/**
 * Translator for a message addressed to someone else than the current visitor (notification,
 * e-mail).
 */
export async function getRecipientTranslator(userId: string) {
  const language = await languageOfUser(userId)
  const translations = await loadTranslations(language)
  const t = (key: string, params: Record<string, string> = {}) =>
    Object.entries(params).reduce(
      (text, [name, value]) => text.replace(`{${name}}`, () => value),
      getTranslationValue(translations, key),
    )
  return { t, language }
}
