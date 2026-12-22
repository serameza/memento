'use server'

import { normalizeNoteFont, type NoteFontId } from '@/lib/theme/note-font'
import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { revalidatePath, revalidateTag } from 'next/cache'

type UserAISettingsData = {
  titleSuggestions?: boolean
  semanticSearch?: boolean
  paragraphRefactor?: boolean
  memoryEcho?: boolean
  memoryEchoFrequency?: 'daily' | 'weekly' | 'custom'
  aiProvider?: 'auto' | 'openai' | 'ollama'
  preferredLanguage?:
    | 'auto'
    | 'en'
    | 'fr'
    | 'es'
    | 'de'
    | 'fa'
    | 'it'
    | 'pt'
    | 'ru'
    | 'zh'
    | 'ja'
    | 'ko'
    | 'ar'
    | 'hi'
    | 'nl'
    | 'pl'
  demoMode?: boolean
  showRecentNotes?: boolean
  emailNotifications?: boolean
  desktopNotifications?: boolean
  anonymousAnalytics?: boolean
  fontSize?: 'small' | 'medium' | 'large'
  languageDetection?: boolean
  autoLabeling?: boolean
  noteHistory?: boolean
  noteHistoryMode?: 'manual' | 'auto'
  fontFamily?: NoteFontId
  autoSave?: boolean
  aiProcessingConsent?: boolean
  svgComplexity?: 'simple' | 'illustrated' | 'rich'
  showLabs?: boolean
}

/** Only fields that exist on `UserAISettings` in Prisma (excludes e.g. `theme`, which lives on `User`). */
const USER_AI_SETTINGS_PRISMA_KEYS = [
  'titleSuggestions',
  'semanticSearch',
  'paragraphRefactor',
  'memoryEcho',
  'memoryEchoFrequency',
  'aiProvider',
  'preferredLanguage',
  'fontSize',
  'demoMode',
  'showRecentNotes',
  'emailNotifications',
  'desktopNotifications',
  'anonymousAnalytics',
  'languageDetection',
  'autoLabeling',
  'noteHistory',
  'noteHistoryMode',
  'fontFamily',
  'autoSave',
  'aiProcessingConsent',
  'svgComplexity',
  'showLabs',
] as const

type UserAISettingsPrismaKey = (typeof USER_AI_SETTINGS_PRISMA_KEYS)[number]

function pickUserAISettingsForDb(
  input: UserAISettingsData,
): Partial<Record<UserAISettingsPrismaKey, unknown>> {
  const out: Partial<Record<UserAISettingsPrismaKey, unknown>> = {}
  for (const key of USER_AI_SETTINGS_PRISMA_KEYS) {
    const v = input[key]
    if (v !== undefined) {
      out[key] = v
    }
  }
  return out
}

/**
 * Update AI settings for the current user
 */
export async function updateAISettings(settings: UserAISettingsData) {
  const session = await auth()

  if (!session?.user?.id) {
    console.error('[updateAISettings] Unauthorized: No session or user ID')
    throw new Error('Unauthorized')
  }

  try {
    const data = pickUserAISettingsForDb(settings)
    // Demo mode speeds up Memory Echo for testing: administrators only.
    if ('demoMode' in data && (session.user as { role?: string }).role !== 'ADMIN')
      delete data.demoMode
    if (data.fontFamily !== undefined) data.fontFamily = normalizeNoteFont(String(data.fontFamily))
    if (Object.keys(data).length === 0) {
      return { success: true }
    }

    // Scalar values only (pickUserAISettingsForDb): the cast avoids Prisma's update-operation types.
    const payload = data as Record<string, string | boolean | undefined>

    // Upsert settings (create if not exists, update if exists)
    await prisma.userAISettings.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        ...payload,
      },
      update: payload,
    })

    revalidatePath('/settings/ai', 'page')
    revalidatePath('/settings/appearance', 'page')
    revalidatePath('/', 'layout')
    revalidateTag('ai-settings', 'default')

    return { success: true }
  } catch (error) {
    console.error('Error updating AI settings:', error)
    const raw = error instanceof Error ? error.message : String(error)
    const isSchema =
      /no such column|notesViewMode|Unknown column|does not exist/i.test(raw) ||
      (typeof raw === 'string' && raw.includes('UserAISettings') && raw.includes('column'))
    if (isSchema) {
      throw new Error(
        'The database schema is out of date (missing column). In the memento-note folder, run: npx prisma migrate deploy',
      )
    }
    throw new Error('Failed to update AI settings')
  }
}

/**
 * Get AI settings for the current user (Cached)
 */
import { unstable_cache } from 'next/cache'

// Internal cached function to fetch settings from DB
const getCachedAISettings = unstable_cache(
  async (userId: string) => {
    try {
      const settings = await prisma.userAISettings.findUnique({
        where: { userId },
      })

      if (!settings) {
        return {
          titleSuggestions: true,
          semanticSearch: true,
          paragraphRefactor: true,
          memoryEcho: true,
          memoryEchoFrequency: 'daily' as const,
          aiProvider: 'auto' as const,
          preferredLanguage: 'auto' as const,
          demoMode: false,
          showRecentNotes: false,
          emailNotifications: false,
          desktopNotifications: false,
          anonymousAnalytics: false,
          theme: 'light' as const,
          fontSize: 'medium' as const,
          languageDetection: true,
          autoLabeling: true,
          noteHistory: true,
          noteHistoryMode: 'auto' as const,
          fontFamily: 'inter' as const,
          autoSave: true,
          aiProcessingConsent: false,
          svgComplexity: 'simple' as const,
          showLabs: false,
        }
      }

      return {
        titleSuggestions: settings.titleSuggestions,
        semanticSearch: settings.semanticSearch,
        paragraphRefactor: settings.paragraphRefactor,
        memoryEcho: settings.memoryEcho,
        memoryEchoFrequency: (settings.memoryEchoFrequency || 'daily') as
          'daily' | 'weekly' | 'custom',
        aiProvider: (settings.aiProvider || 'auto') as 'auto' | 'openai' | 'ollama',
        preferredLanguage: (settings.preferredLanguage || 'auto') as
          | 'auto'
          | 'en'
          | 'fr'
          | 'es'
          | 'de'
          | 'fa'
          | 'it'
          | 'pt'
          | 'ru'
          | 'zh'
          | 'ja'
          | 'ko'
          | 'ar'
          | 'hi'
          | 'nl'
          | 'pl',
        demoMode: settings.demoMode,
        showRecentNotes: settings.showRecentNotes,
        emailNotifications: settings.emailNotifications,
        desktopNotifications: settings.desktopNotifications,
        anonymousAnalytics: settings.anonymousAnalytics,
        fontSize: (settings.fontSize || 'medium') as 'small' | 'medium' | 'large',
        languageDetection: settings.languageDetection ?? true,
        autoLabeling: settings.autoLabeling ?? true,
        noteHistory: settings.noteHistory ?? false,
        noteHistoryMode: (settings.noteHistoryMode ?? 'auto') as 'manual' | 'auto',
        fontFamily: normalizeNoteFont(settings.fontFamily),
        autoSave: settings.autoSave ?? true,
        aiProcessingConsent: settings.aiProcessingConsent ?? false,
        svgComplexity: ((settings as any).svgComplexity ?? 'simple') as
          'simple' | 'illustrated' | 'rich',
        showLabs: settings.showLabs ?? false,
      }
    } catch (error) {
      console.error('Error getting AI settings:', error)
      // Return defaults on error
      return {
        titleSuggestions: true,
        semanticSearch: true,
        paragraphRefactor: true,
        memoryEcho: true,
        memoryEchoFrequency: 'daily' as const,
        aiProvider: 'auto' as const,
        preferredLanguage: 'auto' as const,
        demoMode: false,
        showRecentNotes: false,
        emailNotifications: false,
        desktopNotifications: false,
        anonymousAnalytics: false,
        theme: 'light' as const,
        fontSize: 'medium' as const,
        languageDetection: true,
        autoLabeling: true,
        noteHistory: true,
        noteHistoryMode: 'auto' as const,
        fontFamily: 'inter' as const,
        autoSave: true,
        aiProcessingConsent: false,
        svgComplexity: 'simple' as const,
        showLabs: false,
      }
    }
  },
  ['user-ai-settings'],
  { tags: ['ai-settings'] },
)

export async function getAISettings(userId?: string) {
  // A server action can be called with any argument: only the signed-in user's settings are readable.
  const session = await auth()
  const id = !userId || userId === session?.user?.id ? session?.user?.id : undefined

  // Return defaults for non-logged-in users
  if (!id) {
    return {
      titleSuggestions: true,
      semanticSearch: true,
      paragraphRefactor: true,
      memoryEcho: true,
      memoryEchoFrequency: 'daily' as const,
      aiProvider: 'auto' as const,
      preferredLanguage: 'auto' as const,
      demoMode: false,
      showRecentNotes: false,
      emailNotifications: false,
      desktopNotifications: false,
      anonymousAnalytics: false,
      theme: 'light' as const,
      fontSize: 'medium' as const,
      languageDetection: true,
      autoLabeling: true,
      noteHistory: true,
      noteHistoryMode: 'auto' as const,
      fontFamily: 'inter' as const,
      autoSave: true,
      aiProcessingConsent: false,
      svgComplexity: 'simple' as const,
      showLabs: false,
    }
  }

  return getCachedAISettings(id)
}

/**
 * Check if a specific AI feature is enabled for the user
 */
export async function isAIFeatureEnabled(feature: keyof UserAISettingsData): Promise<boolean> {
  const settings = await getAISettings()

  switch (feature) {
    case 'titleSuggestions':
      return settings.titleSuggestions
    case 'semanticSearch':
      return settings.semanticSearch
    case 'paragraphRefactor':
      return settings.paragraphRefactor
    case 'memoryEcho':
      return settings.memoryEcho
    case 'noteHistory':
      return settings.noteHistory
    default:
      return true
  }
}
