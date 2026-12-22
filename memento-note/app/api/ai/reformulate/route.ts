import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { paragraphRefactorService } from '@/lib/ai/services/paragraph-refactor.service'
import { getAISettings } from '@/app/actions/ai-settings'
import { hasUserAiConsent, aiConsentForbiddenResponse } from '@/lib/consent/server-consent'
import { markAiUsage } from '@/lib/ai/usage/context'

export async function POST(request: NextRequest) {
  try {
    const session = await auth()

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!(await hasUserAiConsent())) {
      return aiConsentForbiddenResponse()
    }

    // Respect user's paragraphRefactor toggle (Assistant IA)
    const userSettings = await getAISettings(session.user.id)
    if (userSettings.paragraphRefactor === false) {
      return NextResponse.json({ error: 'Feature disabled' }, { status: 403 })
    }

    const { text, option, format, language, writePrompt } = await request.json()

    // Map option to refactor mode
    const modeMap: Record<
      string,
      'clarify' | 'shorten' | 'improveStyle' | 'fix_grammar' | 'translate' | 'explain' | 'write'
    > = {
      clarify: 'clarify',
      shorten: 'shorten',
      improve: 'improveStyle',
      fix_grammar: 'fix_grammar',
      translate: 'translate',
      explain: 'explain',
      write: 'write',
    }

    const mode = modeMap[option]
    if (!mode) {
      return NextResponse.json(
        {
          error:
            'Invalid option. Use: clarify, shorten, improve, fix_grammar, translate, explain, or write',
        },
        { status: 400 },
      )
    }

    const validation = paragraphRefactorService.validateWordCount(
      typeof text === 'string' ? text : '',
      mode,
    )
    if (!validation.valid) {
      return NextResponse.json(
        {
          error: validation.error,
          errorKey: validation.errorKey,
          params: validation.params,
        },
        { status: 400 },
      )
    }
    if (mode === 'write' && !(typeof writePrompt === 'string' && writePrompt.trim())) {
      return NextResponse.json({ error: 'Missing instruction' }, { status: 400 })
    }

    markAiUsage({ userId: session.user.id, feature: 'reformulate' })

    // Use the ParagraphRefactorService
    const result = await paragraphRefactorService.refactor(
      text || '',
      mode,
      format === 'html' ? 'html' : 'markdown',
      language,
      writePrompt,
    )

    return NextResponse.json({
      originalText: result.original,
      reformulatedText: result.refactored,
      option: option,
      language: result.language,
      wordCountChange: result.wordCountChange,
    })
  } catch (error: any) {
    console.error('[reformulate]', error)
    return NextResponse.json(
      { error: 'Failed to reformulate text', errorKey: 'ai.genericError' },
      { status: 500 },
    )
  }
}
