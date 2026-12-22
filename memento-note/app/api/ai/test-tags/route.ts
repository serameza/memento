import { NextResponse } from 'next/server'
import { getTagsProvider } from '@/lib/ai/factory'
import { getSystemConfig } from '@/lib/config'
import { auth } from '@/auth'

export async function POST() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if ((session.user as { role?: string }).role !== 'ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  try {
    const config = await getSystemConfig()
    const provider = getTagsProvider(config)

    const testContent =
      'This is a test note about artificial intelligence and machine learning. It contains keywords like AI, ML, neural networks, and deep learning.'

    const startTime = Date.now()
    const tags = await provider.generateTags(testContent)
    const endTime = Date.now()

    if (!tags || tags.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'No tags generated',
          provider: config.AI_PROVIDER_TAGS || 'ollama',
          model: config.AI_MODEL_TAGS || 'granite4:latest',
        },
        { status: 500 },
      )
    }

    return NextResponse.json({
      success: true,
      provider: config.AI_PROVIDER_TAGS || 'ollama',
      model: config.AI_MODEL_TAGS || 'granite4:latest',
      tags,
      responseTime: endTime - startTime,
    })
  } catch (error: unknown) {
    const config = await getSystemConfig()
    const message = error instanceof Error ? error.message : 'Unknown error'

    return NextResponse.json(
      {
        success: false,
        error: message,
        provider: config.AI_PROVIDER_TAGS || 'ollama',
        model: config.AI_MODEL_TAGS || 'granite4:latest',
        stack:
          process.env.NODE_ENV === 'development' && error instanceof Error
            ? error.stack
            : undefined,
      },
      { status: 500 },
    )
  }
}
