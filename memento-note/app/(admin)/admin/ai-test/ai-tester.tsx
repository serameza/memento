'use client'

import { Button } from '@/components/ui/button'
import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { Loader2, Clock, Sparkles } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { SettingsPill, SettingsRow } from '@/components/settings/settings-rows'

interface TestResult {
  success: boolean
  provider?: string
  model?: string
  responseTime?: number
  tags?: Array<{ tag: string; confidence: number }>
  embeddingLength?: number
  firstValues?: number[]
  chatResponse?: string
  error?: string
  details?: any
}

export function AI_TESTER({ type }: { type: 'tags' | 'embeddings' | 'chat' }) {
  const { t } = useLanguage()
  const [isLoading, setIsLoading] = useState(false)
  const [result, setResult] = useState<TestResult | null>(null)
  const [config, setConfig] = useState<any>(null)

  useEffect(() => {
    fetchConfig()
  }, [])

  const fetchConfig = async () => {
    try {
      const response = await fetch('/api/ai/config')
      const data = await response.json()
      setConfig(data)

      if (data.previousTest) {
        setResult(data.previousTest[type] || null)
      }
    } catch (error) {
      console.error('Failed to fetch config:', error)
    }
  }

  const typeLabel = t(
    type === 'tags'
      ? 'appViews.admin.settings.tabTags'
      : type === 'chat'
        ? 'appViews.admin.settings.tabChat'
        : 'appViews.admin.settings.tabEmbeddings',
  )

  const runTest = async () => {
    setIsLoading(true)
    const startTime = Date.now()

    try {
      const response = await fetch(`/api/ai/test-${type}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })

      const endTime = Date.now()
      const contentType = response.headers.get('content-type') || ''
      if (!contentType.includes('application/json')) {
        const bodyPreview = (await response.text()).slice(0, 200)
        throw new Error(
          response.status === 404
            ? t('appViews.admin.aiTest.apiNotFound', { path: `/api/ai/test-${type}` })
            : t('appViews.admin.aiTest.nonJson', { status: response.status, preview: bodyPreview }),
        )
      }
      const data = await response.json()

      setResult({
        ...data,
        responseTime: endTime - startTime,
      })

      if (data.success) {
        toast.success(t('admin.aiTest.testSuccessToast', { type: typeLabel }), {
          description: `${data.provider} · ${endTime - startTime} ms`,
        })
      } else {
        toast.error(t('admin.aiTest.testFailedToast', { type: typeLabel }), {
          description: data.error || t('appViews.admin.aiTest.unknownError'),
        })
      }
    } catch (error: any) {
      const endTime = Date.now()
      const errorResult = {
        success: false,
        error: error.message || t('appViews.admin.aiTest.networkError'),
        responseTime: endTime - startTime,
      }
      setResult(errorResult)
      toast.error(t('admin.aiTest.testError', { error: error.message }))
    } finally {
      setIsLoading(false)
    }
  }

  const getProviderInfo = () => {
    if (!config) return { provider: '...', model: '...' }

    if (type === 'tags') {
      return {
        provider: config.AI_PROVIDER_TAGS || 'ollama',
        model: config.AI_MODEL_TAGS || 'granite4:latest',
      }
    } else if (type === 'chat') {
      return {
        provider: config.AI_PROVIDER_CHAT || config.AI_PROVIDER_TAGS || 'ollama',
        model: config.AI_MODEL_CHAT || 'granite4:latest',
      }
    } else {
      return {
        provider: config.AI_PROVIDER_EMBEDDING || 'ollama',
        model: config.AI_MODEL_EMBEDDING || 'embeddinggemma:latest',
      }
    }
  }

  const providerInfo = getProviderInfo()

  return (
    <>
      <SettingsRow
        label={t('admin.ai.provider')}
        control={<span className="font-mono text-xs text-foreground">{providerInfo.provider}</span>}
      />
      <SettingsRow
        label={t('admin.ai.model')}
        control={
          <span
            className="max-w-[16rem] truncate font-mono text-xs text-foreground"
            title={providerInfo.model}
          >
            {providerInfo.model}
          </span>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2" aria-live="polite">
          {result ? (
            <SettingsPill dot tone={result.success ? 'success' : 'destructive'}>
              {result.success ? t('admin.aiTest.testPassed') : t('admin.aiTest.testFailed')}
            </SettingsPill>
          ) : null}
          {result?.responseTime ? (
            <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-muted-foreground">
              <Clock size={12} aria-hidden />
              {result.responseTime} ms
            </span>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ai"
          className="px-3.5"
          onClick={runTest}
          disabled={isLoading}
        >
          {isLoading ? (
            <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden />
          ) : (
            <Sparkles aria-hidden />
          )}
          {isLoading ? t('admin.aiTest.testing') : t('admin.aiTest.runTest')}
        </Button>
      </div>

      {/* Response Content - Tags */}
      {result && type === 'tags' && result.success && result.tags && (
        <div className="py-3.5">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            {t('admin.aiTest.generatedTags')}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {result.tags.map((tag, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-xs text-foreground"
              >
                {tag.tag}
                <span className="font-mono tabular-nums text-muted-foreground">
                  {Math.round(tag.confidence * 100)} %
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Response Content - Chat */}
      {result && type === 'chat' && result.success && result.chatResponse && (
        <div className="py-3.5">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            {t('appViews.admin.aiTest.modelResponse')}
          </p>
          <blockquote className="border-s-2 border-border ps-3 font-serif text-[17px] italic leading-relaxed text-body-ink">
            {result.chatResponse}
          </blockquote>
        </div>
      )}

      {/* Response Content - Embeddings */}
      {result && type === 'embeddings' && result.success && result.embeddingLength && (
        <div className="space-y-3 py-3.5">
          <p className="flex items-baseline gap-2">
            <span className="font-serif text-3xl leading-none tabular-nums text-foreground">
              {result.embeddingLength}
            </span>
            <span className="text-[13px] text-muted-foreground">
              {t('admin.aiTest.vectorDimensions')}
            </span>
          </p>
          {result.firstValues && result.firstValues.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                {t('admin.aiTest.first5Values')}
              </p>
              <div className="flex gap-3 overflow-x-auto rounded-lg bg-muted px-3 py-2 font-mono text-xs tabular-nums text-foreground">
                {result.firstValues.slice(0, 5).map((v, i) => (
                  <span key={i}>{v.toFixed(4)}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Error Details */}
      {result && !result.success && result.error && (
        <div className="py-3.5">
          <p className="mb-1 text-xs font-medium text-destructive">
            {t('appViews.admin.aiTest.errorDetails')}
          </p>
          <p className="text-[13px] leading-relaxed text-destructive">{result.error}</p>
          {result.details && (
            <details className="mt-3">
              <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                {t('admin.aiTest.technicalDetails')}
              </summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs leading-snug text-muted-foreground">
                {JSON.stringify(result.details, null, 2)}
              </pre>
            </details>
          )}
        </div>
      )}
    </>
  )
}
