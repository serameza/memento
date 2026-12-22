'use client'

import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Combobox } from '@/components/ui/combobox'
import { updateSystemConfig, testEmail } from '@/app/actions/admin-settings'
import { toast } from 'sonner'
import { useState, useEffect, useCallback } from 'react'
import { TestTube, RefreshCw } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { usePlural } from '@/lib/i18n/use-plural'
import { cn } from '@/lib/utils'
import { segmentClass, segmentedTrackClass } from '@/components/view-header'
import {
  SettingsCard,
  SettingsGroup,
  SettingsPill,
  SettingsRow,
  SettingsSelect,
} from '@/components/settings/settings-rows'
import { AdminField, adminIconButton, adminInputClass, adminPillLink } from '@/components/admin-ui'

type AIProvider =
  | 'ollama'
  | 'openai'
  | 'anthropic'
  | 'anthropic_custom'
  | 'custom'
  | 'deepseek'
  | 'openrouter'
  | 'mistral'
  | 'zai'
  | 'lmstudio'
  | 'google'
  | 'minimax'
  | 'glm'

/** Providers that cannot be used for embeddings in Memento (no embedding API wired). */
const PROVIDERS_WITHOUT_EMBEDDINGS: AIProvider[] = ['anthropic', 'anthropic_custom']

// Provider config metadata
const PROVIDER_META: Record<
  AIProvider,
  {
    apiKeyLabel: string
    baseUrlLabel: string
    hasApiKey: boolean
    hasBaseUrl: boolean
    isLocal: boolean
  }
> = {
  ollama: {
    apiKeyLabel: '',
    baseUrlLabel: 'admin.ai.baseUrl',
    hasApiKey: false,
    hasBaseUrl: true,
    isLocal: true,
  },
  openai: {
    apiKeyLabel: 'OPENAI_API_KEY',
    baseUrlLabel: '',
    hasApiKey: true,
    hasBaseUrl: false,
    isLocal: false,
  },
  anthropic: {
    apiKeyLabel: 'ANTHROPIC_API_KEY',
    baseUrlLabel: '',
    hasApiKey: true,
    hasBaseUrl: false,
    isLocal: false,
  },
  anthropic_custom: {
    apiKeyLabel: 'ANTHROPIC_CUSTOM_API_KEY',
    baseUrlLabel: 'admin.ai.baseUrl',
    hasApiKey: true,
    hasBaseUrl: true,
    isLocal: false,
  },
  deepseek: {
    apiKeyLabel: 'DEEPSEEK_API_KEY',
    baseUrlLabel: '',
    hasApiKey: true,
    hasBaseUrl: false,
    isLocal: false,
  },
  openrouter: {
    apiKeyLabel: 'OPENROUTER_API_KEY',
    baseUrlLabel: '',
    hasApiKey: true,
    hasBaseUrl: false,
    isLocal: false,
  },
  mistral: {
    apiKeyLabel: 'MISTRAL_API_KEY',
    baseUrlLabel: '',
    hasApiKey: true,
    hasBaseUrl: false,
    isLocal: false,
  },
  zai: {
    apiKeyLabel: 'ZAI_API_KEY',
    baseUrlLabel: '',
    hasApiKey: true,
    hasBaseUrl: false,
    isLocal: false,
  },
  lmstudio: {
    apiKeyLabel: '',
    baseUrlLabel: 'admin.ai.baseUrl',
    hasApiKey: false,
    hasBaseUrl: true,
    isLocal: true,
  },
  custom: {
    apiKeyLabel: 'CUSTOM_OPENAI_API_KEY',
    baseUrlLabel: 'admin.ai.baseUrl',
    hasApiKey: true,
    hasBaseUrl: true,
    isLocal: false,
  },
  google: {
    apiKeyLabel: 'GOOGLE_GENERATIVE_AI_API_KEY',
    baseUrlLabel: '',
    hasApiKey: true,
    hasBaseUrl: false,
    isLocal: false,
  },
  minimax: {
    apiKeyLabel: 'MINIMAX_API_KEY',
    baseUrlLabel: '',
    hasApiKey: true,
    hasBaseUrl: false,
    isLocal: false,
  },
  glm: {
    apiKeyLabel: 'GLM_API_KEY',
    baseUrlLabel: '',
    hasApiKey: true,
    hasBaseUrl: false,
    isLocal: false,
  },
}

// Config key names for each provider's API key (used to read/save from config)
const API_KEY_CONFIG: Record<AIProvider, string> = {
  ollama: '',
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  anthropic_custom: 'ANTHROPIC_CUSTOM_API_KEY',
  deepseek: 'DEEPSEEK_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
  mistral: 'MISTRAL_API_KEY',
  zai: 'ZAI_API_KEY',
  lmstudio: 'LMSTUDIO_API_KEY',
  custom: 'CUSTOM_OPENAI_API_KEY',
  google: 'GOOGLE_GENERATIVE_AI_API_KEY',
  minimax: 'MINIMAX_API_KEY',
  glm: 'GLM_API_KEY',
}

const BASE_URL_CONFIG: Record<AIProvider, string> = {
  ollama: 'OLLAMA_BASE_URL',
  openai: '',
  anthropic: '',
  anthropic_custom: 'ANTHROPIC_CUSTOM_BASE_URL',
  deepseek: '',
  openrouter: '',
  mistral: '',
  zai: '',
  lmstudio: 'LMSTUDIO_BASE_URL',
  custom: 'CUSTOM_OPENAI_BASE_URL',
  google: '',
  minimax: '',
  glm: '',
}

const DEFAULT_BASE_URLS: Record<AIProvider, string> = {
  ollama: 'http://localhost:11434',
  openai: '',
  anthropic: '',
  anthropic_custom: '',
  deepseek: 'https://api.deepseek.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  mistral: 'https://api.mistral.ai/v1',
  zai: 'https://api.zukijourney.com/v1',
  lmstudio: 'http://localhost:1234/v1',
  custom: '',
  google: '',
  minimax: 'https://api.minimax.io/v1',
  glm: 'https://open.bigmodel.ai/api/paas/v4',
}

// Suggested models per provider (shown as hints in Combobox - user can always type a custom name)
const SUGGESTED_MODELS: Record<string, string[]> = {
  openai: [
    'gpt-4.1',
    'gpt-4.1-mini',
    'gpt-4.1-nano',
    'gpt-4o',
    'gpt-4o-mini',
    'o3-mini',
    'o4-mini',
    'gpt-4-turbo',
    'gpt-3.5-turbo',
  ],
  anthropic: [
    'claude-sonnet-4-20250514',
    'claude-sonnet-4-5',
    'claude-opus-4-20250514',
    'claude-opus-4-5',
    'claude-haiku-4-5',
    'claude-3-haiku-20240307',
  ],
  anthropic_custom: [
    'MiniMax-M2.7',
    'MiniMax-M2.7-highspeed',
    'MiniMax-M2.5',
    'MiniMax-M2.5-highspeed',
    'MiniMax-M2.1',
    'MiniMax-M2.1-highspeed',
    'MiniMax-M2',
    'claude-sonnet-4-20250514',
  ],
  openrouter: [
    'openai/gpt-4o-mini',
    'openai/gpt-4.1-mini',
    'anthropic/claude-sonnet-4',
    'google/gemini-2.5-flash-preview',
    'google/gemma-4-26b-a4b-it',
    'meta-llama/llama-4-maverick',
    'deepseek/deepseek-chat-v3-0324',
  ],
  deepseek: ['deepseek-chat', 'deepseek-reasoner'],
  mistral: [
    'mistral-small-latest',
    'mistral-medium-latest',
    'mistral-large-latest',
    'codestral-latest',
    'mistral-embed',
  ],
  zai: ['gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4o-mini', 'claude-sonnet-4', 'gemini-2.5-flash'],
  google: ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-1.0-pro'],
  minimax: ['abab6.5-chat', 'abab6.5s-chat', 'abab5.5-chat'],
  glm: ['glm-4', 'glm-4-air', 'glm-4-flash', 'glm-3-turbo'],
}

const SUGGESTED_EMBEDDINGS: Record<string, string[]> = {
  openai: ['text-embedding-3-small', 'text-embedding-3-large', 'text-embedding-ada-002'],
  openrouter: ['openai/text-embedding-3-small'],
  mistral: ['mistral-embed'],
  zai: ['text-embedding-3-small', 'text-embedding-3-large'],
}

type ModelPurpose = 'tags' | 'embeddings' | 'chat' | 'slides'

export function AdminSettingsForm({ config }: { config: Record<string, string> }) {
  const { t } = useLanguage()
  const tp = usePlural()
  const [activeAiTab, setActiveAiTab] = useState<'tags' | 'embeddings' | 'chat' | 'slides'>('tags')
  const [isSaving, setIsSaving] = useState(false)
  const [isTesting, setIsTesting] = useState(false)

  // Local state for Checkbox
  const [allowRegister, setAllowRegister] = useState(config.ALLOW_REGISTRATION !== 'false')
  const [smtpSecure, setSmtpSecure] = useState(config.SMTP_SECURE === 'true')
  const [smtpIgnoreCert, setSmtpIgnoreCert] = useState(config.SMTP_IGNORE_CERT === 'true')

  // Agent tools state
  const [webSearchProvider, setWebSearchProvider] = useState(
    config.WEB_SEARCH_PROVIDER || 'searxng',
  )

  // Email provider state
  const [emailProvider, setEmailProvider] = useState<'resend' | 'smtp'>(
    (config.EMAIL_PROVIDER as 'resend' | 'smtp') || (config.RESEND_API_KEY ? 'resend' : 'smtp'),
  )
  const [emailTestResult, setEmailTestResult] = useState<{
    provider: 'resend' | 'smtp'
    success: boolean
    message?: string
  } | null>(null)
  const [isTestingSearch, setIsTestingSearch] = useState(false)
  const [searchTestResult, setSearchTestResult] = useState<{
    success: boolean
    message: string
  } | null>(null)

  // AI Provider state - separated for tags, embeddings, and chat
  const [tagsProvider, setTagsProvider] = useState<AIProvider>(
    (config.AI_PROVIDER_TAGS as AIProvider) || 'ollama',
  )
  const [embeddingsProvider, setEmbeddingsProvider] = useState<AIProvider>(() => {
    const v = (config.AI_PROVIDER_EMBEDDING as AIProvider) || 'ollama'
    return PROVIDERS_WITHOUT_EMBEDDINGS.includes(v) ? 'ollama' : v
  })
  const [chatProvider, setChatProvider] = useState<AIProvider>(
    (config.AI_PROVIDER_CHAT as AIProvider) || 'ollama',
  )
  const [slidesProvider, setSlidesProvider] = useState<AIProvider>(
    (config.AI_PROVIDER_SLIDES as AIProvider) ||
      (config.AI_PROVIDER_CHAT as AIProvider) ||
      'ollama',
  )

  // Selected Models State
  const [selectedTagsModel, setSelectedTagsModel] = useState<string>(config.AI_MODEL_TAGS || '')
  const [selectedEmbeddingModel, setSelectedEmbeddingModel] = useState<string>(
    config.AI_MODEL_EMBEDDING || '',
  )
  const [selectedChatModel, setSelectedChatModel] = useState<string>(config.AI_MODEL_CHAT || '')
  const [selectedSlidesModel, setSelectedSlidesModel] = useState<string>(
    config.AI_MODEL_SLIDES || '',
  )

  const [tagsFallbackProvider, setTagsFallbackProvider] = useState<string>(
    config.AI_PROVIDER_TAGS_FALLBACK || '',
  )
  const [embedFallbackProvider, setEmbedFallbackProvider] = useState<string>(
    config.AI_PROVIDER_EMBEDDING_FALLBACK || '',
  )
  const [chatFallbackProvider, setChatFallbackProvider] = useState<string>(
    config.AI_PROVIDER_CHAT_FALLBACK || '',
  )

  const [dimensionWarning, setDimensionWarning] = useState<{
    dbDimension: number
    modelDimension: number
  } | null>(null)
  const [isMigrating, setIsMigrating] = useState(false)

  // Dynamic Models State (for local providers with /api/tags or /v1/models endpoints)
  const [dynamicModels, setDynamicModels] = useState<Record<ModelPurpose, string[]>>({
    tags: [],
    embeddings: [],
    chat: [],
    slides: [],
  })
  const [isLoadingModels, setIsLoadingModels] = useState<Record<ModelPurpose, boolean>>({
    tags: false,
    embeddings: false,
    chat: false,
    slides: false,
  })

  // Fetch models from local providers (Ollama, LM Studio) or cloud providers with /v1/models
  const fetchModels = useCallback(
    async (
      purpose: ModelPurpose,
      provider: AIProvider,
      url: string,
      apiKey?: string,
      { silent = false }: { silent?: boolean } = {},
    ) => {
      setIsLoadingModels((prev) => ({ ...prev, [purpose]: true }))
      try {
        const params = new URLSearchParams({
          type: provider === 'ollama' ? 'ollama' : 'custom',
          url,
          kind: purpose,
        })
        if (apiKey) params.set('key', apiKey)
        const res = await fetch(`/api/admin/models?${params}`)
        const result = await res.json()

        if (result.success && result.models.length > 0) {
          setDynamicModels((prev) => ({ ...prev, [purpose]: result.models }))
        } else if (!result.success && !silent) {
          toast.error(`${t('admin.ai.fetchModelsFailed')}: ${result.error}`)
        }
      } catch (error) {
        console.error(error)
        if (!silent) toast.error(t('admin.ai.fetchModelsFailed'))
      } finally {
        setIsLoadingModels((prev) => ({ ...prev, [purpose]: false }))
      }
    },
    [t],
  )

  // On opening, each tab asks its provider for its models. Failures stay silent here: a provider that
  // is not running yet is normal, and the refresh button says what went wrong.
  useEffect(() => {
    const ollama = (url?: string) => url || config.OLLAMA_BASE_URL || DEFAULT_BASE_URLS.ollama
    const chosen: [ModelPurpose, AIProvider, string][] = [
      ['tags', tagsProvider, ollama(config.OLLAMA_BASE_URL_TAGS)],
      ['embeddings', embeddingsProvider, ollama(config.OLLAMA_BASE_URL_EMBEDDING)],
      ['chat', chatProvider, ollama(config.OLLAMA_BASE_URL_CHAT)],
      ['slides', slidesProvider, ollama(config.OLLAMA_BASE_URL_CHAT)],
    ]
    for (const [purpose, provider, ollamaUrl] of chosen) {
      if (provider === 'ollama') {
        void fetchModels(purpose, provider, ollamaUrl, undefined, { silent: true })
      } else if (provider === 'lmstudio') {
        const url = config.LMSTUDIO_BASE_URL || DEFAULT_BASE_URLS.lmstudio
        void fetchModels(purpose, provider, url, undefined, { silent: true })
      } else if (PROVIDER_META[provider]?.hasApiKey && provider !== 'anthropic_custom') {
        const url = DEFAULT_BASE_URLS[provider]
        const key = config[API_KEY_CONFIG[provider]]
        if (url && key) void fetchModels(purpose, provider, url, key, { silent: true })
      }
    }
    // Only the saved configuration counts here, not the choices made on the page since.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Build model options for Combobox: dynamic models + current saved + suggested
  const buildModelOptions = useCallback(
    (purpose: ModelPurpose, provider: AIProvider, currentValue: string) => {
      const dynamic = dynamicModels[purpose] || []
      const suggested =
        purpose === 'embeddings'
          ? SUGGESTED_EMBEDDINGS[provider] || []
          : SUGGESTED_MODELS[provider] || []

      const allModels = new Set<string>()
      dynamic.forEach((m) => allModels.add(m))
      suggested.forEach((m) => allModels.add(m))
      if (currentValue) allModels.add(currentValue)

      const options = Array.from(allModels)
        .sort()
        .map((m) => ({ value: m, label: m }))
      return options
    },
    [dynamicModels],
  )

  const handleSaveSecurity = async () => {
    setIsSaving(true)
    const data = {
      ALLOW_REGISTRATION: allowRegister ? 'true' : 'false',
    }

    const result = await updateSystemConfig(data)
    setIsSaving(false)

    if (result.error) {
      toast.error(t('admin.security.updateFailed'))
    } else {
      toast.success(t('admin.security.updateSuccess'))
    }
  }

  const handleSaveAI = async (formData: FormData) => {
    setIsSaving(true)
    const data: Record<string, string> = {}

    try {
      // Tags provider
      const tagsProv = formData.get('AI_PROVIDER_TAGS') as AIProvider
      if (!tagsProv) throw new Error(t('admin.ai.providerTagsRequired'))
      data.AI_PROVIDER_TAGS = tagsProv

      const tagsModel = formData.get('AI_MODEL_TAGS') as string
      if (tagsModel) data.AI_MODEL_TAGS = tagsModel

      const tagsFallbackProv = formData.get('AI_PROVIDER_TAGS_FALLBACK') as string
      data.AI_PROVIDER_TAGS_FALLBACK = tagsFallbackProv?.trim() ?? ''
      const tagsFallbackModel = formData.get('AI_MODEL_TAGS_FALLBACK') as string
      if (tagsFallbackModel) data.AI_MODEL_TAGS_FALLBACK = tagsFallbackModel

      // Save provider-specific config for tags
      if (tagsProv === 'ollama') {
        const ollamaUrl = formData.get('BASE_URL_ollama_tags') as string
        if (ollamaUrl) data.OLLAMA_BASE_URL_TAGS = ollamaUrl
      } else if (tagsProv === 'lmstudio') {
        const url = formData.get('BASE_URL_lmstudio_tags') as string
        if (url) data.LMSTUDIO_BASE_URL = url
      } else {
        const apiKeyConfigKey = API_KEY_CONFIG[tagsProv]
        if (apiKeyConfigKey) {
          const apiKey = formData.get(`API_KEY_${tagsProv}_tags`) as string
          if (apiKey) data[apiKeyConfigKey] = apiKey
        }
        const baseUrlConfigKey = BASE_URL_CONFIG[tagsProv]
        if (baseUrlConfigKey) {
          const baseUrl = formData.get(`BASE_URL_${tagsProv}_tags`) as string
          if (baseUrl) data[baseUrlConfigKey] = baseUrl
        }
      }

      // Embeddings provider
      const embedProv = formData.get('AI_PROVIDER_EMBEDDING') as AIProvider
      if (!embedProv) throw new Error(t('admin.ai.providerEmbeddingRequired'))
      data.AI_PROVIDER_EMBEDDING = embedProv

      const embedModel = formData.get('AI_MODEL_EMBEDDING') as string
      if (embedModel) data.AI_MODEL_EMBEDDING = embedModel

      const embedFallbackProv = formData.get('AI_PROVIDER_EMBEDDING_FALLBACK') as string
      data.AI_PROVIDER_EMBEDDING_FALLBACK = embedFallbackProv?.trim() ?? ''
      const embedFallbackModel = formData.get('AI_MODEL_EMBEDDING_FALLBACK') as string
      if (embedFallbackModel) data.AI_MODEL_EMBEDDING_FALLBACK = embedFallbackModel

      // Save provider-specific config for embeddings
      if (embedProv === 'ollama') {
        const ollamaUrl = formData.get('BASE_URL_ollama_embeddings') as string
        if (ollamaUrl) data.OLLAMA_BASE_URL_EMBEDDING = ollamaUrl
      } else if (embedProv === 'lmstudio') {
        const url = formData.get('BASE_URL_lmstudio_embeddings') as string
        if (url) data.LMSTUDIO_BASE_URL = url
      } else {
        const apiKeyConfigKey = API_KEY_CONFIG[embedProv]
        if (apiKeyConfigKey) {
          const apiKey = formData.get(`API_KEY_${embedProv}_embeddings`) as string
          if (apiKey) data[apiKeyConfigKey] = apiKey
        }
        const baseUrlConfigKey = BASE_URL_CONFIG[embedProv]
        if (baseUrlConfigKey) {
          const baseUrl = formData.get(`BASE_URL_${embedProv}_embeddings`) as string
          if (baseUrl) data[baseUrlConfigKey] = baseUrl
        }
      }

      // Chat provider
      const chatProv = formData.get('AI_PROVIDER_CHAT') as AIProvider
      if (chatProv) {
        data.AI_PROVIDER_CHAT = chatProv

        const chatModel = formData.get('AI_MODEL_CHAT') as string
        if (chatModel) data.AI_MODEL_CHAT = chatModel

        const chatFallbackProv = formData.get('AI_PROVIDER_CHAT_FALLBACK') as string
        data.AI_PROVIDER_CHAT_FALLBACK = chatFallbackProv?.trim() ?? ''
        const chatFallbackModel = formData.get('AI_MODEL_CHAT_FALLBACK') as string
        if (chatFallbackModel) data.AI_MODEL_CHAT_FALLBACK = chatFallbackModel

        // Save provider-specific config for chat
        if (chatProv === 'ollama') {
          const ollamaUrl = formData.get('BASE_URL_ollama_chat') as string
          if (ollamaUrl) data.OLLAMA_BASE_URL_CHAT = ollamaUrl
        } else if (chatProv === 'lmstudio') {
          const url = formData.get('BASE_URL_lmstudio_chat') as string
          if (url) data.LMSTUDIO_BASE_URL = url
        } else {
          const apiKeyConfigKey = API_KEY_CONFIG[chatProv]
          if (apiKeyConfigKey) {
            const apiKey = formData.get(`API_KEY_${chatProv}_chat`) as string
            if (apiKey) data[apiKeyConfigKey] = apiKey
          }
          const baseUrlConfigKey = BASE_URL_CONFIG[chatProv]
          if (baseUrlConfigKey) {
            const baseUrl = formData.get(`BASE_URL_${chatProv}_chat`) as string
            if (baseUrl) data[baseUrlConfigKey] = baseUrl
          }
        }
      }

      // Slides provider (dedicated model for deck generation — never auto-renamed)
      const slidesProv = formData.get('AI_PROVIDER_SLIDES') as string
      data.AI_PROVIDER_SLIDES = slidesProv?.trim() ?? ''
      const slidesModel = formData.get('AI_MODEL_SLIDES') as string
      data.AI_MODEL_SLIDES = slidesModel?.trim() ?? ''
      if (slidesProv) {
        if (slidesProv === 'ollama') {
          const ollamaUrl = formData.get('BASE_URL_ollama_slides') as string
          if (ollamaUrl) data.OLLAMA_BASE_URL_CHAT = ollamaUrl
        } else if (slidesProv === 'lmstudio') {
          const url = formData.get('BASE_URL_lmstudio_slides') as string
          if (url) data.LMSTUDIO_BASE_URL = url
        } else {
          const apiKeyConfigKey = API_KEY_CONFIG[slidesProv as AIProvider]
          if (apiKeyConfigKey) {
            const apiKey = formData.get(`API_KEY_${slidesProv}_slides`) as string
            if (apiKey) data[apiKeyConfigKey] = apiKey
          }
          const baseUrlConfigKey = BASE_URL_CONFIG[slidesProv as AIProvider]
          if (baseUrlConfigKey) {
            const baseUrl = formData.get(`BASE_URL_${slidesProv}_slides`) as string
            if (baseUrl) data[baseUrlConfigKey] = baseUrl
          }
        }
      }

      const result = await updateSystemConfig(data)
      setIsSaving(false)

      if (result.error) {
        toast.error(t('admin.ai.updateFailed') + ': ' + result.error)
      } else {
        toast.success(t('admin.ai.updateSuccess'))

        setDimensionWarning(null)
        try {
          const dimRes = await fetch('/api/admin/embeddings/dimension', { method: 'POST' })
          const dimData = await dimRes.json()
          if (dimData.success && !dimData.match) {
            setDimensionWarning({
              dbDimension: dimData.dbDimension,
              modelDimension: dimData.modelDimension,
            })
          }
        } catch {
          // the dimension check is a warning only; the settings are already saved
        }
      }
    } catch (error: any) {
      setIsSaving(false)
      toast.error(t('general.error') + ': ' + error.message)
    }
  }

  const handleMigrateEmbeddings = async () => {
    setIsMigrating(true)
    try {
      const res = await fetch('/api/admin/embeddings/migrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      const data = await res.json()
      if (data.success) {
        toast.success(data.message)
        setDimensionWarning(null)
      } else {
        toast.error(data.error || 'Migration failed')
      }
    } catch (error: any) {
      toast.error(error.message)
    } finally {
      setIsMigrating(false)
    }
  }

  const handleSaveEmail = async (formData: FormData) => {
    setIsSaving(true)
    const data: Record<string, string> = { EMAIL_PROVIDER: emailProvider }

    if (emailProvider === 'resend') {
      const key = formData.get('RESEND_API_KEY') as string
      if (key) data.RESEND_API_KEY = key
      const from = formData.get('SMTP_FROM') as string
      if (from) data.SMTP_FROM = from
    } else {
      data.SMTP_HOST = formData.get('SMTP_HOST') as string
      data.SMTP_PORT = formData.get('SMTP_PORT') as string
      data.SMTP_USER = formData.get('SMTP_USER') as string
      data.SMTP_PASS = formData.get('SMTP_PASS') as string
      data.SMTP_FROM = formData.get('SMTP_FROM') as string
      data.SMTP_IGNORE_CERT = smtpIgnoreCert ? 'true' : 'false'
      data.SMTP_SECURE = smtpSecure ? 'true' : 'false'
    }

    const result = await updateSystemConfig(data)
    setIsSaving(false)

    if (result.error) {
      toast.error(t('admin.smtp.updateFailed'))
    } else {
      toast.success(t('admin.smtp.updateSuccess'))
    }
  }

  const handleTestEmail = async () => {
    setIsTesting(true)
    try {
      const result: any = await testEmail(emailProvider)
      if (result.success) {
        toast.success(t('admin.smtp.testSuccess'))
        setEmailTestResult({ provider: emailProvider, success: true })
      } else {
        toast.error(t('admin.smtp.testFailed', { error: result.error }))
        setEmailTestResult({ provider: emailProvider, success: false, message: result.error })
      }
    } catch (e: any) {
      toast.error(t('general.error') + ': ' + e.message)
      setEmailTestResult({ provider: emailProvider, success: false, message: e.message })
    } finally {
      setIsTesting(false)
    }
  }

  const handleTestSearch = async () => {
    setIsTestingSearch(true)
    setSearchTestResult(null)
    try {
      const url =
        (document.getElementById('SEARXNG_URL') as HTMLInputElement)?.value ||
        config.SEARXNG_URL ||
        'http://localhost:8080'
      const apiKey =
        (document.getElementById('BRAVE_SEARCH_API_KEY') as HTMLInputElement)?.value ||
        config.BRAVE_SEARCH_API_KEY ||
        ''
      const res = await fetch('/api/admin/test-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: webSearchProvider, searxngUrl: url, braveApiKey: apiKey }),
      })
      const data = await res.json()
      setSearchTestResult(data)
    } catch (e: any) {
      setSearchTestResult({ success: false, message: e.message })
    } finally {
      setIsTestingSearch(false)
    }
  }

  const handleSaveTools = async (formData: FormData) => {
    setIsSaving(true)
    const data = {
      WEB_SEARCH_PROVIDER: (formData.get('WEB_SEARCH_PROVIDER') as string) || 'searxng',
      SEARXNG_URL: (formData.get('SEARXNG_URL') as string) || '',
      BRAVE_SEARCH_API_KEY: (formData.get('BRAVE_SEARCH_API_KEY') as string) || '',
      JINA_API_KEY: (formData.get('JINA_API_KEY') as string) || '',
    }

    const result = await updateSystemConfig(data)
    setIsSaving(false)

    if (result.error) {
      toast.error(t('admin.tools.updateFailed'))
    } else {
      toast.success(t('admin.tools.updateSuccess'))
    }
  }

  // Renders the provider config fields (API key, base URL) for a given provider and purpose
  const refreshButton = (onClick: () => void, disabled: boolean, loading: boolean) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={t('admin.ai.refreshModels')}
      aria-label={t('admin.ai.refreshModels')}
      className={cn(adminIconButton, 'size-8 border border-border')}
    >
      <RefreshCw size={14} className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />
    </button>
  )

  // Renders the provider config rows (API key, base URL, model) for a given provider and purpose
  const renderProviderConfig = (
    provider: AIProvider,
    purpose: ModelPurpose,
    currentValue: string,
    onModelChange: (v: string) => void,
  ) => {
    const meta = PROVIDER_META[provider]
    const loading = isLoadingModels[purpose]

    return (
      <>
        {/* API Key field (cloud providers without base URL get the refresh button inline) */}
        {meta.hasApiKey && (
          <SettingsRow
            label={t('admin.ai.apiKey')}
            htmlFor={`API_KEY_${provider}_${purpose}`}
            stack
            control={
              <div className="flex w-full items-center gap-1.5 sm:w-72">
                <input
                  id={`API_KEY_${provider}_${purpose}`}
                  name={`API_KEY_${provider}_${purpose}`}
                  type="password"
                  defaultValue={config[API_KEY_CONFIG[provider]] || ''}
                  placeholder={`${API_KEY_CONFIG[provider]}...`}
                  className={cn(adminInputClass, 'font-mono text-xs')}
                />
                {!meta.hasBaseUrl &&
                  refreshButton(
                    () => {
                      const keyInput = document.getElementById(
                        `API_KEY_${provider}_${purpose}`,
                      ) as HTMLInputElement
                      const url = DEFAULT_BASE_URLS[provider] || ''
                      const key = keyInput?.value || config[API_KEY_CONFIG[provider]] || ''
                      if (url && key) fetchModels(purpose, provider, url, key)
                    },
                    loading || provider === 'anthropic',
                    loading,
                  )}
              </div>
            }
          />
        )}

        {/* Base URL field */}
        {meta.hasBaseUrl && (
          <SettingsRow
            label={t('admin.ai.baseUrl')}
            htmlFor={`BASE_URL_${provider}_${purpose}`}
            stack
            control={
              <div className="flex w-full items-center gap-1.5 sm:w-72">
                <input
                  id={`BASE_URL_${provider}_${purpose}`}
                  name={`BASE_URL_${provider}_${purpose}`}
                  defaultValue={
                    provider === 'ollama'
                      ? purpose === 'tags'
                        ? config.OLLAMA_BASE_URL_TAGS || config.OLLAMA_BASE_URL
                        : purpose === 'embeddings'
                          ? config.OLLAMA_BASE_URL_EMBEDDING || config.OLLAMA_BASE_URL
                          : config.OLLAMA_BASE_URL_CHAT || config.OLLAMA_BASE_URL
                      : provider === 'lmstudio'
                        ? config.LMSTUDIO_BASE_URL || DEFAULT_BASE_URLS.lmstudio
                        : config[BASE_URL_CONFIG[provider]] || DEFAULT_BASE_URLS[provider] || ''
                  }
                  placeholder={
                    provider === 'anthropic_custom'
                      ? 'https://api.minimax.io/anthropic'
                      : DEFAULT_BASE_URLS[provider] || t('admin.ai.baseUrl')
                  }
                  className={cn(adminInputClass, 'font-mono text-xs')}
                />
                {refreshButton(
                  () => {
                    if (provider === 'anthropic_custom') {
                      toast.info(t('admin.ai.anthropicCustomNoModelList'))
                      return
                    }
                    const urlInput = document.getElementById(
                      `BASE_URL_${provider}_${purpose}`,
                    ) as HTMLInputElement
                    const keyInput = meta.hasApiKey
                      ? (document.getElementById(
                          `API_KEY_${provider}_${purpose}`,
                        ) as HTMLInputElement)
                      : null
                    const url = urlInput?.value || DEFAULT_BASE_URLS[provider] || ''
                    const key =
                      keyInput?.value ||
                      (meta.hasApiKey ? config[API_KEY_CONFIG[provider]] : undefined)
                    if (url) fetchModels(purpose, provider, url, key)
                  },
                  loading || provider === 'anthropic_custom',
                  loading,
                )}
              </div>
            }
          />
        )}

        {/* Model selection - always editable Combobox */}
        <AdminField
          label={t('admin.ai.model')}
          hint={
            loading
              ? t('admin.ai.fetchingModels')
              : dynamicModels[purpose].length > 0
                ? tp('admin.ai.modelsAvailable', dynamicModels[purpose].length)
                : provider === 'anthropic'
                  ? t('admin.ai.anthropicModelHint')
                  : provider === 'anthropic_custom'
                    ? t('admin.ai.anthropicCustomModelHint')
                    : provider === 'ollama' || provider === 'lmstudio'
                      ? t('admin.ai.selectOllamaModel')
                      : t('admin.ai.enterUrlToLoad')
          }
        >
          <Combobox
            options={buildModelOptions(purpose, provider, currentValue)}
            value={currentValue}
            onChange={onModelChange}
            placeholder={currentValue || t('admin.ai.clickToLoadModels')}
            searchPlaceholder={t('admin.ai.searchModel')}
            emptyMessage={t('admin.ai.noModels')}
            allowCustomValue
          />
        </AdminField>
      </>
    )
  }

  // Provider dropdown options
  const providerOptions = [
    { value: 'ollama', label: t('admin.ai.providerOllamaOption') },
    { value: 'openai', label: t('admin.ai.providerOpenAIOption') },
    { value: 'anthropic', label: t('admin.ai.providerAnthropicOption') },
    { value: 'anthropic_custom', label: t('admin.ai.providerAnthropicCustomOption') },
    { value: 'deepseek', label: t('admin.ai.providerDeepSeekOption') },
    { value: 'openrouter', label: t('admin.ai.providerOpenRouterOption') },
    { value: 'mistral', label: t('admin.ai.providerMistralOption') },
    { value: 'zai', label: t('admin.ai.providerZAIOption') },
    { value: 'lmstudio', label: t('admin.ai.providerLMStudioOption') },
    { value: 'google', label: 'Google Gemini' },
    { value: 'minimax', label: 'MiniMax' },
    { value: 'glm', label: 'Zhipu GLM' },
    { value: 'custom', label: t('admin.ai.providerCustomOption') },
  ]

  // Some translated labels start with an emoji: the interface shows none.
  for (const opt of providerOptions) opt.label = opt.label.replace(/^[^\p{L}\p{N}(]+/u, '')

  const embeddingsProviderOptions = providerOptions.filter(
    (opt) => !PROVIDERS_WITHOUT_EMBEDDINGS.includes(opt.value as AIProvider),
  )

  const s = 'appViews.admin.settings'
  const aiTabs = [
    { id: 'tags' as const, label: t(`${s}.tabTags`) },
    { id: 'embeddings' as const, label: t(`${s}.tabEmbeddings`) },
    { id: 'chat' as const, label: t(`${s}.tabChat`) },
    { id: 'slides' as const, label: t('admin.ai.slidesTab') },
  ]

  const providerSelect = (
    id: string,
    value: string,
    onChange: (value: string) => void,
    options: { value: string; label: string }[],
    keyPrefix: string,
    withNone = false,
  ) => (
    <SettingsSelect
      id={id}
      name={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="sm:w-72"
    >
      {withNone && <option value="">{t('admin.ai.fallbackNone')}</option>}
      {options.map((opt) => (
        <option key={`${keyPrefix}-${opt.value}`} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </SettingsSelect>
  )

  const fallbackRows = (
    purpose: 'TAGS' | 'EMBEDDING' | 'CHAT',
    value: string,
    onChange: (v: string) => void,
    options: { value: string; label: string }[],
  ) => (
    <>
      <SettingsRow
        label={t('admin.ai.fallbackProvider')}
        description={
          <>
            <span className="font-medium text-foreground/80">
              {t('admin.ai.fallbackSectionTitle')}
            </span>
            {' · '}
            {t('admin.ai.fallbackSectionDescription')}
          </>
        }
        htmlFor={`AI_PROVIDER_${purpose}_FALLBACK`}
        stack
        control={providerSelect(
          `AI_PROVIDER_${purpose}_FALLBACK`,
          value,
          onChange,
          options,
          `fb-${purpose}`,
          true,
        )}
      />
      <SettingsRow
        label={t('admin.ai.fallbackModel')}
        htmlFor={`AI_MODEL_${purpose}_FALLBACK`}
        stack
        control={
          <input
            id={`AI_MODEL_${purpose}_FALLBACK`}
            name={`AI_MODEL_${purpose}_FALLBACK`}
            defaultValue={config[`AI_MODEL_${purpose}_FALLBACK`] || ''}
            placeholder={t('admin.ai.fallbackModelPlaceholder')}
            className={cn(adminInputClass, 'font-mono text-xs sm:w-72')}
          />
        }
      />
    </>
  )

  const panelIntro = (title: string, description: string) => (
    <div className="mb-3">
      <h3 className="text-[13px] font-medium text-foreground">{title}</h3>
      <p className="mt-0.5 max-w-[62ch] text-[13px] leading-relaxed text-muted-foreground">
        {description}
      </p>
    </div>
  )

  const formFooter = (children: React.ReactNode) => (
    <div className="mt-4 flex flex-wrap items-center justify-end gap-2">{children}</div>
  )

  return (
    <div className="max-w-[760px] space-y-14">
      {/* ── Security ── */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          handleSaveSecurity()
        }}
      >
        <SettingsGroup
          title={t('admin.security.title')}
          description={t('admin.security.description')}
        >
          <SettingsRow
            label={t('admin.security.allowPublicRegistration')}
            description={t('admin.security.allowPublicRegistrationDescription')}
            htmlFor="ALLOW_REGISTRATION"
            control={
              <Switch
                id="ALLOW_REGISTRATION"
                checked={allowRegister}
                onCheckedChange={(c) => setAllowRegister(!!c)}
              />
            }
          />
        </SettingsGroup>
        {formFooter(
          <Button type="submit" variant="ink" className="px-4" disabled={isSaving}>
            {t(`${s}.save`)}
          </Button>,
        )}
      </form>

      {/* ── AI providers ── */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          handleSaveAI(new FormData(e.currentTarget))
        }}
      >
        <SettingsGroup bare title={t('admin.ai.title')} description={t('admin.ai.description')}>
          <div
            role="tablist"
            aria-label={t('admin.ai.title')}
            className={cn(segmentedTrackClass, 'mb-5 max-w-full overflow-x-auto')}
          >
            {aiTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeAiTab === tab.id}
                onClick={() => setActiveAiTab(tab.id)}
                className={cn(segmentClass(activeAiTab === tab.id), 'whitespace-nowrap')}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tags Generation Provider */}
          <div className={activeAiTab === 'tags' ? 'block' : 'hidden'} role="tabpanel">
            {panelIntro(
              t('admin.ai.tagsGenerationProvider'),
              t('admin.ai.tagsGenerationDescription'),
            )}
            <SettingsCard>
              <SettingsRow
                label={t('admin.ai.provider')}
                htmlFor="AI_PROVIDER_TAGS"
                stack
                control={providerSelect(
                  'AI_PROVIDER_TAGS',
                  tagsProvider,
                  (v) => {
                    setTagsProvider(v as AIProvider)
                    setSelectedTagsModel('')
                    setDynamicModels((prev) => ({ ...prev, tags: [] }))
                  },
                  providerOptions,
                  'tags',
                )}
              />
              <input type="hidden" name="AI_MODEL_TAGS" value={selectedTagsModel} />
              {renderProviderConfig(tagsProvider, 'tags', selectedTagsModel, setSelectedTagsModel)}
              {fallbackRows('TAGS', tagsFallbackProvider, setTagsFallbackProvider, providerOptions)}
            </SettingsCard>
          </div>

          {/* Embeddings Provider */}
          <div className={activeAiTab === 'embeddings' ? 'block' : 'hidden'} role="tabpanel">
            {panelIntro(t('admin.ai.embeddingsProvider'), t('admin.ai.embeddingsDescription'))}
            {dimensionWarning && (
              <div
                role="alert"
                className="mb-4 space-y-2 rounded-2xl bg-warning/10 px-4 py-3 text-warning"
              >
                <p className="flex items-center gap-2 text-[13px] font-medium">
                  <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
                  {t('admin.ai.dimensionMismatch')}
                </p>
                <p className="text-xs leading-relaxed">
                  {t('admin.ai.dimensionMismatchDetail', {
                    dbDimension: dimensionWarning.dbDimension,
                    modelDimension: dimensionWarning.modelDimension,
                  })}
                </p>
                <p className="text-xs leading-relaxed">{t('admin.ai.dimensionMismatchAction')}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-full border-warning/40 px-3 text-warning hover:bg-warning/15 hover:text-warning"
                  disabled={isMigrating}
                  onClick={handleMigrateEmbeddings}
                >
                  {isMigrating ? t('admin.ai.migrating') : t('admin.ai.migrateButton')}
                </Button>
              </div>
            )}
            <SettingsCard>
              <SettingsRow
                label={t('admin.ai.provider')}
                description={t('admin.ai.currentProvider', { provider: embeddingsProvider })}
                htmlFor="AI_PROVIDER_EMBEDDING"
                stack
                control={providerSelect(
                  'AI_PROVIDER_EMBEDDING',
                  embeddingsProvider,
                  (v) => {
                    setEmbeddingsProvider(v as AIProvider)
                    setSelectedEmbeddingModel('')
                    setDynamicModels((prev) => ({ ...prev, embeddings: [] }))
                  },
                  embeddingsProviderOptions,
                  'embed',
                )}
              />
              <input type="hidden" name="AI_MODEL_EMBEDDING" value={selectedEmbeddingModel} />
              {renderProviderConfig(
                embeddingsProvider,
                'embeddings',
                selectedEmbeddingModel,
                setSelectedEmbeddingModel,
              )}
              {fallbackRows(
                'EMBEDDING',
                embedFallbackProvider,
                setEmbedFallbackProvider,
                embeddingsProviderOptions,
              )}
            </SettingsCard>
          </div>

          {/* Chat Provider */}
          <div className={activeAiTab === 'chat' ? 'block' : 'hidden'} role="tabpanel">
            {panelIntro(t('admin.ai.chatProvider'), t('admin.ai.chatDescription'))}
            <SettingsCard>
              <SettingsRow
                label={t('admin.ai.provider')}
                htmlFor="AI_PROVIDER_CHAT"
                stack
                control={providerSelect(
                  'AI_PROVIDER_CHAT',
                  chatProvider,
                  (v) => {
                    setChatProvider(v as AIProvider)
                    setSelectedChatModel('')
                    setDynamicModels((prev) => ({ ...prev, chat: [] }))
                  },
                  providerOptions,
                  'chat',
                )}
              />
              <input type="hidden" name="AI_MODEL_CHAT" value={selectedChatModel} />
              {renderProviderConfig(chatProvider, 'chat', selectedChatModel, setSelectedChatModel)}
              {fallbackRows('CHAT', chatFallbackProvider, setChatFallbackProvider, providerOptions)}
            </SettingsCard>
          </div>

          {/* Slides Provider — dedicated model for deck generation */}
          <div className={activeAiTab === 'slides' ? 'block' : 'hidden'} role="tabpanel">
            {panelIntro(t('admin.ai.slidesProvider'), t('admin.ai.slidesDescription'))}
            <SettingsCard>
              <SettingsRow
                label={t('admin.ai.provider')}
                htmlFor="AI_PROVIDER_SLIDES"
                stack
                control={providerSelect(
                  'AI_PROVIDER_SLIDES',
                  slidesProvider,
                  (v) => {
                    setSlidesProvider(v as AIProvider)
                    setSelectedSlidesModel('')
                    setDynamicModels((prev) => ({ ...prev, slides: [] }))
                  },
                  providerOptions,
                  'slides',
                )}
              />
              <input type="hidden" name="AI_MODEL_SLIDES" value={selectedSlidesModel} />
              {renderProviderConfig(
                slidesProvider,
                'slides',
                selectedSlidesModel,
                setSelectedSlidesModel,
              )}
            </SettingsCard>
          </div>
        </SettingsGroup>
        {formFooter(
          <>
            <a href="/admin/ai-test" className={adminPillLink}>
              <TestTube size={14} aria-hidden />
              {t('admin.ai.openTestPanel')}
            </a>
            <Button type="submit" variant="ink" className="px-4" disabled={isSaving}>
              {isSaving ? t('admin.ai.saving') : t('admin.ai.saveSettings')}
            </Button>
          </>,
        )}
      </form>

      {/* ── Email ── */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          handleSaveEmail(new FormData(e.currentTarget))
        }}
      >
        <SettingsGroup title={t('admin.email.title')} description={t('admin.email.description')}>
          <SettingsRow
            label={t('admin.email.provider')}
            control={
              <div
                role="radiogroup"
                aria-label={t('admin.email.provider')}
                className={segmentedTrackClass}
              >
                {(['resend', 'smtp'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="radio"
                    aria-checked={emailProvider === item}
                    onClick={() => setEmailProvider(item)}
                    className={segmentClass(emailProvider === item)}
                  >
                    {item === 'resend' ? 'Resend' : 'SMTP'}
                  </button>
                ))}
              </div>
            }
          />
          <SettingsRow
            label={t('admin.email.status')}
            description={`${t('admin.email.activeProvider')} : ${emailProvider === 'resend' ? 'Resend' : 'SMTP'}`}
            stack
            control={
              <>
                <SettingsPill dot tone={config.RESEND_API_KEY ? 'success' : 'neutral'}>
                  Resend{config.RESEND_API_KEY ? ` · ${t('admin.email.keySet')}` : ''}
                </SettingsPill>
                <SettingsPill dot tone={config.SMTP_HOST ? 'success' : 'neutral'}>
                  SMTP
                  {config.SMTP_HOST ? ` · ${config.SMTP_HOST}:${config.SMTP_PORT || '587'}` : ''}
                </SettingsPill>
              </>
            }
          >
            {emailTestResult && (
              <p
                className={cn(
                  'mt-2.5 flex items-start gap-2 text-xs',
                  emailTestResult.success ? 'text-success' : 'text-destructive',
                )}
              >
                <span aria-hidden className="mt-[5px] size-1.5 shrink-0 rounded-full bg-current" />
                <span>
                  {emailTestResult.provider === 'resend' ? 'Resend' : 'SMTP'} —{' '}
                  {emailTestResult.success
                    ? t('admin.email.testOk')
                    : `${t('admin.email.testFail')}: ${emailTestResult.message || ''}`}
                </span>
              </p>
            )}
          </SettingsRow>

          {emailProvider === 'resend' ? (
            <>
              <SettingsRow
                label={t('admin.resend.apiKey')}
                description={t('admin.resend.apiKeyHint')}
                htmlFor="RESEND_API_KEY"
                stack
                control={
                  <input
                    id="RESEND_API_KEY"
                    name="RESEND_API_KEY"
                    type="password"
                    defaultValue={config.RESEND_API_KEY || ''}
                    placeholder="re_..."
                    className={cn(adminInputClass, 'font-mono text-xs sm:w-72')}
                  />
                }
              />
              <SettingsRow
                label={t('admin.smtp.fromEmail')}
                htmlFor="SMTP_FROM"
                stack
                control={
                  <input
                    id="SMTP_FROM"
                    name="SMTP_FROM"
                    defaultValue={config.SMTP_FROM || ''}
                    placeholder="noreply@example.com"
                    className={cn(adminInputClass, 'sm:w-72')}
                  />
                }
              />
              {config.RESEND_API_KEY && (
                <SettingsRow
                  label={t('admin.resend.configured')}
                  control={
                    <SettingsPill dot tone="success">
                      Resend
                    </SettingsPill>
                  }
                />
              )}
            </>
          ) : (
            <>
              <SettingsRow
                label={t('admin.smtp.host')}
                htmlFor="SMTP_HOST"
                stack
                control={
                  <input
                    id="SMTP_HOST"
                    name="SMTP_HOST"
                    defaultValue={config.SMTP_HOST || ''}
                    placeholder="smtp.example.com"
                    className={cn(adminInputClass, 'font-mono text-xs sm:w-72')}
                  />
                }
              />
              <SettingsRow
                label={t('admin.smtp.port')}
                htmlFor="SMTP_PORT"
                control={
                  <input
                    id="SMTP_PORT"
                    name="SMTP_PORT"
                    defaultValue={config.SMTP_PORT || '587'}
                    placeholder="587"
                    className={cn(adminInputClass, 'w-24 font-mono text-xs')}
                  />
                }
              />
              <SettingsRow
                label={t('admin.smtp.username')}
                htmlFor="SMTP_USER"
                stack
                control={
                  <input
                    id="SMTP_USER"
                    name="SMTP_USER"
                    defaultValue={config.SMTP_USER || ''}
                    className={cn(adminInputClass, 'sm:w-72')}
                  />
                }
              />
              <SettingsRow
                label={t('admin.smtp.password')}
                htmlFor="SMTP_PASS"
                stack
                control={
                  <input
                    id="SMTP_PASS"
                    name="SMTP_PASS"
                    type="password"
                    defaultValue={config.SMTP_PASS || ''}
                    className={cn(adminInputClass, 'sm:w-72')}
                  />
                }
              />
              <SettingsRow
                label={t('admin.smtp.fromEmail')}
                htmlFor="SMTP_FROM"
                stack
                control={
                  <input
                    id="SMTP_FROM"
                    name="SMTP_FROM"
                    defaultValue={config.SMTP_FROM || ''}
                    className={cn(adminInputClass, 'sm:w-72')}
                  />
                }
              />
              <SettingsRow
                label={t('admin.smtp.forceSSL')}
                htmlFor="SMTP_SECURE"
                control={
                  <Switch
                    id="SMTP_SECURE"
                    checked={smtpSecure}
                    onCheckedChange={(c) => setSmtpSecure(!!c)}
                  />
                }
              />
              <SettingsRow
                label={<span className="text-warning">{t('admin.smtp.ignoreCertErrors')}</span>}
                htmlFor="SMTP_IGNORE_CERT"
                control={
                  <Switch
                    id="SMTP_IGNORE_CERT"
                    checked={smtpIgnoreCert}
                    onCheckedChange={(c) => setSmtpIgnoreCert(!!c)}
                  />
                }
              />
            </>
          )}
        </SettingsGroup>
        {formFooter(
          <>
            <Button
              type="button"
              variant="outline"
              className="rounded-full px-3.5"
              onClick={handleTestEmail}
              disabled={isTesting}
            >
              {isTesting ? t('admin.smtp.sending') : t('admin.smtp.testEmail')}
            </Button>
            <Button type="submit" variant="ink" className="px-4" disabled={isSaving}>
              {t('admin.email.saveSettings')}
            </Button>
          </>,
        )}
      </form>

      {/* ── Agent tools ── */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          handleSaveTools(new FormData(e.currentTarget))
        }}
      >
        <SettingsGroup title={t('admin.tools.title')} description={t('admin.tools.description')}>
          <SettingsRow
            label={t('admin.tools.searchProvider')}
            htmlFor="WEB_SEARCH_PROVIDER"
            stack
            control={
              <SettingsSelect
                id="WEB_SEARCH_PROVIDER"
                name="WEB_SEARCH_PROVIDER"
                value={webSearchProvider}
                onChange={(e) => setWebSearchProvider(e.target.value)}
                className="sm:w-72"
              >
                <option value="searxng">{t('admin.tools.searxng')}</option>
                <option value="brave">{t('admin.tools.brave')}</option>
                <option value="both">{t('admin.tools.both')}</option>
              </SettingsSelect>
            }
          />
          {(webSearchProvider === 'searxng' || webSearchProvider === 'both') && (
            <SettingsRow
              label={t('admin.tools.searxngUrl')}
              htmlFor="SEARXNG_URL"
              stack
              control={
                <input
                  id="SEARXNG_URL"
                  name="SEARXNG_URL"
                  defaultValue={config.SEARXNG_URL || 'http://localhost:8080'}
                  placeholder="http://localhost:8080"
                  className={cn(adminInputClass, 'font-mono text-xs sm:w-72')}
                />
              }
            />
          )}
          {(webSearchProvider === 'brave' || webSearchProvider === 'both') && (
            <SettingsRow
              label={t('admin.tools.braveKey')}
              htmlFor="BRAVE_SEARCH_API_KEY"
              stack
              control={
                <input
                  id="BRAVE_SEARCH_API_KEY"
                  name="BRAVE_SEARCH_API_KEY"
                  type="password"
                  defaultValue={config.BRAVE_SEARCH_API_KEY || ''}
                  placeholder="BSA-..."
                  className={cn(adminInputClass, 'font-mono text-xs sm:w-72')}
                />
              }
            />
          )}
          <SettingsRow
            label={t('admin.tools.jinaKey')}
            description={t('admin.tools.jinaKeyDescription')}
            htmlFor="JINA_API_KEY"
            stack
            control={
              <input
                id="JINA_API_KEY"
                name="JINA_API_KEY"
                type="password"
                defaultValue={config.JINA_API_KEY || ''}
                placeholder={t('admin.tools.jinaKeyOptional')}
                className={cn(adminInputClass, 'font-mono text-xs sm:w-72')}
              />
            }
          />
          {searchTestResult && (
            <div className="py-3.5">
              <SettingsPill
                dot
                tone={searchTestResult.success ? 'success' : 'destructive'}
                className="whitespace-normal"
              >
                {searchTestResult.message}
              </SettingsPill>
            </div>
          )}
        </SettingsGroup>
        {formFooter(
          <>
            <Button
              type="button"
              variant="outline"
              className="rounded-full px-3.5"
              onClick={handleTestSearch}
              disabled={isTestingSearch}
            >
              {isTestingSearch ? t('admin.tools.testing') : t('admin.tools.testSearch')}
            </Button>
            <Button type="submit" variant="ink" className="px-4" disabled={isSaving}>
              {t('admin.tools.saveSettings')}
            </Button>
          </>,
        )}
      </form>
    </div>
  )
}
