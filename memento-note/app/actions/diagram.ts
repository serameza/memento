'use server'

import { auth } from '@/auth'
import { hasUserAiConsent } from '@/lib/consent/server-consent'
import {
  DiagramGenerationError,
  generateDiagram,
  passageToDiagramSource,
} from '@/lib/ai/services/diagram-generator.service'
import { runWithAiUsage } from '@/lib/ai/usage/context'

/**
 * Editor block menu → diagram of one passage, inserted under the block by the client.
 * Same prompt, schema and builder as the AI panel (`generateDiagram`, passage mode).
 */

/** Typed failure reasons; the client maps them to translated messages (lib/ai/ai-error-message.ts). */
type DiagramGenerationErrorCode =
  'UNAUTHORIZED' | 'AI_CONSENT_REQUIRED' | 'SOURCE_TOO_SHORT' | 'GENERATION_FAILED'

type DiagramGenerationResult = {
  success: boolean
  canvasId?: string
  code?: DiagramGenerationErrorCode
  /** i18n key of the message to show, when the code alone does not say it */
  errorKey?: string
}

export async function generateDiagramFromText(
  text: string,
  noteId?: string,
): Promise<DiagramGenerationResult> {
  const session = await auth()
  if (!session?.user?.id) {
    return { success: false, code: 'UNAUTHORIZED' }
  }
  const userId = session.user.id

  // GDPR: no text leaves for an AI provider without AI-processing consent.
  if (!(await hasUserAiConsent())) {
    return { success: false, code: 'AI_CONSENT_REQUIRED' }
  }

  try {
    passageToDiagramSource(text)
    const result = await runWithAiUsage({ userId, feature: 'excalidraw_generate' }, () =>
      generateDiagram({ userId, text, noteIds: noteId ? [noteId] : undefined }),
    )
    return { success: true, canvasId: result.canvasId }
  } catch (err) {
    if (err instanceof DiagramGenerationError && err.message === 'SOURCE_TOO_SHORT') {
      return {
        success: false,
        code: 'SOURCE_TOO_SHORT',
        errorKey: 'blockAction.createDiagramEmpty',
      }
    }
    console.error('[generateDiagramFromText] Error:', err)
    return {
      success: false,
      code: 'GENERATION_FAILED',
      errorKey: 'blockAction.createDiagramFailed',
    }
  }
}
