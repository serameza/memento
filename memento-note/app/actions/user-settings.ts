'use server'

import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { revalidatePath, updateTag } from 'next/cache'
import { unstable_cache } from 'next/cache'
import { normalizeThemeId, type ThemeId } from '@/lib/apply-document-theme'

type UserSettingsData = {
  theme?: ThemeId
  cardSizeMode?: 'variable' | 'uniform'
  accentColor?: string
}

/**
 * Update user settings (theme, etc.)
 */
export async function updateUserSettings(settings: UserSettingsData) {
  const session = await auth()

  if (!session?.user?.id) {
    console.error('[updateUserSettings] Unauthorized')
    throw new Error('Unauthorized')
  }

  try {
    const data: { theme?: string; cardSizeMode?: 'variable' | 'uniform'; accentColor?: string } = {}
    if (settings.theme !== undefined) data.theme = normalizeThemeId(settings.theme)
    if (settings.cardSizeMode !== undefined) data.cardSizeMode = settings.cardSizeMode
    if (settings.accentColor !== undefined) data.accentColor = settings.accentColor

    await prisma.user.update({
      where: { id: session.user.id },
      data,
    })

    revalidatePath('/', 'layout')
    updateTag('user-settings')

    return { success: true }
  } catch (error) {
    console.error('Error updating user settings:', error)
    throw new Error(
      'Failed to update user settings: ' + (error instanceof Error ? error.message : String(error)),
    )
  }
}

const getCachedUserSettings = unstable_cache(
  async (userId: string) => {
    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { theme: true, cardSizeMode: true, accentColor: true },
      })

      return {
        theme: normalizeThemeId(user?.theme),
        cardSizeMode: (user?.cardSizeMode || 'variable') as 'variable' | 'uniform',
        accentColor: user?.accentColor || '#A47148',
      }
    } catch (error) {
      console.error('Error getting user settings:', error)
      return {
        theme: 'auto' as const satisfies ThemeId,
        cardSizeMode: 'variable' as const,
        accentColor: '#A47148',
      }
    }
  },
  ['user-settings'],
  { tags: ['user-settings'] },
)

export async function getUserSettings(userId?: string) {
  // Server actions are public endpoints: only the signed-in user's own settings are returned.
  const session = await auth()
  const id = session?.user?.id

  if (!id || (userId && userId !== id)) {
    return {
      theme: 'auto' as const satisfies ThemeId,
      cardSizeMode: 'variable' as const,
      accentColor: '#A47148',
    }
  }

  return getCachedUserSettings(id)
}
