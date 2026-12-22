import { NextResponse } from 'next/server'
import { getSystemConfig } from '@/lib/config'
import { auth } from '@/auth'

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if ((session.user as any).role !== 'ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  try {
    const config = await getSystemConfig()

    return NextResponse.json({
      AI_PROVIDER_TAGS: config.AI_PROVIDER_TAGS || 'not set',
      AI_MODEL_TAGS: config.AI_MODEL_TAGS || 'not set',
      AI_PROVIDER_EMBEDDING: config.AI_PROVIDER_EMBEDDING || 'not set',
      AI_MODEL_EMBEDDING: config.AI_MODEL_EMBEDDING || 'not set',
      AI_PROVIDER_CHAT: config.AI_PROVIDER_CHAT || 'not set',
      AI_MODEL_CHAT: config.AI_MODEL_CHAT || 'not set',
      OPENAI_API_KEY: config.OPENAI_API_KEY ? '***configured***' : '',
      CUSTOM_OPENAI_API_KEY: config.CUSTOM_OPENAI_API_KEY ? '***configured***' : '',
      CUSTOM_OPENAI_BASE_URL: config.CUSTOM_OPENAI_BASE_URL || '',
      OLLAMA_BASE_URL: config.OLLAMA_BASE_URL || 'not set',
    })
  } catch (error: any) {
    return NextResponse.json(
      {
        error: error.message || 'Failed to fetch config',
      },
      { status: 500 },
    )
  }
}
