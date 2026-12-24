import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getSystemConfig } from '@/lib/config'
import { getServerTranslator } from '@/lib/i18n/server-translator'

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user?.id || (session.user as any).role !== 'ADMIN') {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const { provider, searxngUrl, braveApiKey: typedKey } = await request.json()
  const braveApiKey = typedKey || (await getSystemConfig()).BRAVE_SEARCH_API_KEY

  const t = await getServerTranslator()
  const searchFailed = (status: number) =>
    t('serverMessages.searchFailed').replace('{status}', String(status))
  const searchOk = (count: number) => t('serverMessages.searchOk').replace('{count}', String(count))

  try {
    if (provider === 'brave' || provider === 'both') {
      if (!braveApiKey) {
        if (provider === 'brave') {
          return NextResponse.json({
            success: false,
            message: t('serverMessages.searchKeyMissing'),
          })
        }
      } else {
        const res = await fetch('https://api.search.brave.com/res/v1/web/search?q=test&count=1', {
          headers: { Accept: 'application/json', 'X-Subscription-Token': braveApiKey },
        })
        if (!res.ok) {
          return NextResponse.json({
            success: false,
            message: `Brave Search — ${searchFailed(res.status)}`,
          })
        }
        if (provider === 'brave') {
          const data = await res.json()
          return NextResponse.json({
            success: true,
            message: `Brave Search — ${searchOk(data.web?.results?.length ?? 0)}`,
          })
        }
      }
    }

    // Test SearXNG
    const url = (searxngUrl || 'http://localhost:8080').replace(/\/+$/, '')
    const res = await fetch(`${url}/search?q=test&format=json`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    })

    if (!res.ok) {
      return NextResponse.json({
        success: false,
        message: `SearXNG — ${searchFailed(res.status)}`,
      })
    }

    const data = await res.json()
    const count = data.results?.length ?? 0

    return NextResponse.json({
      success: true,
      message: `SearXNG — ${searchOk(count)}`,
    })
  } catch (e: any) {
    const msg = e.name === 'TimeoutError' ? t('serverMessages.requestTimeout') : `${e.message}`
    return NextResponse.json({ success: false, message: msg })
  }
}
