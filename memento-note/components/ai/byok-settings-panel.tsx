'use client'

import { useCallback, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Trash2, CheckCircle2, FlaskConical, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { Switch } from '@/components/ui/switch'
import { SettingsGroup, SettingsPill } from '@/components/settings/settings-rows'

const fieldLabel = 'text-[13px] font-medium text-foreground'
import { providerDisplayName } from '@/lib/ai/provider-labels'
import { PROVIDER_MODEL_SUGGESTIONS } from '@/lib/ai/models-list'

function displayName(provider: string): string {
  return providerDisplayName(provider)
}

function providerHint(provider: string): string {
  const models = PROVIDER_MODEL_SUGGESTIONS[provider] ?? []
  return models.slice(0, 2).join(', ')
}

const MANUAL_MODEL_PROVIDERS = new Set(['custom'])
const NEEDS_BASE_URL = new Set(['custom', 'custom_openai', 'custom_anthropic'])

function getDefaultBaseUrl(p: string): string {
  if (p === 'custom_openai') return 'https://api.openai.com/v1'
  if (p === 'custom_anthropic') return 'https://api.anthropic.com/v1'
  return ''
}

// ─── Types ────────────────────────────────────────────────────────────────────
type SavedKey = {
  provider: string
  alias: string | null
  model: string | null
  baseUrl: string | null
  isActive: boolean
  lastUsedAt: string | null
}

async function loadKeys(): Promise<{ keys: SavedKey[]; allowedProviders: string[] }> {
  const res = await fetch('/api/user/api-keys')
  if (!res.ok) throw new Error('Failed to load')
  return res.json()
}

/** The key travels in the body, never in the URL (server logs). */
function postKey(
  path: 'live-models' | 'verify' | 'test-model',
  body: { provider: string; key?: string; model?: string; baseUrl?: string },
) {
  return fetch(`/api/user/api-keys/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function fetchModelsFromServer(
  provider: string,
  key?: string,
  baseUrl?: string,
): Promise<string[]> {
  const res = await postKey('live-models', { provider, key, baseUrl })
  if (!res.ok) return []
  const body = await res.json()
  return body.success && Array.isArray(body.models) ? body.models : []
}

// ─── Inline edit form for a saved key ────────────────────────────────────────
function EditKeyForm({
  savedKey,
  onDone,
  onInvalidate,
}: {
  savedKey: SavedKey
  onDone: () => void
  onInvalidate: () => void
}) {
  const [alias, setAlias] = useState(savedKey.alias ?? '')
  const [model, setModel] = useState(savedKey.model ?? '')
  const [baseUrl, setBaseUrl] = useState(savedKey.baseUrl ?? getDefaultBaseUrl(savedKey.provider))
  const [newKey, setNewKey] = useState('') // empty = keep existing key
  const [models, setModels] = useState<string[]>([])
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{
    ok: boolean
    latency?: number
    reply?: string
    error?: string
  } | null>(null)

  const { t } = useLanguage()

  const needsUrl = NEEDS_BASE_URL.has(savedKey.provider)
  const manualModel = MANUAL_MODEL_PROVIDERS.has(savedKey.provider)

  // Load models on mount
  useState(() => {
    if (manualModel) return
    fetchModelsFromServer(savedKey.provider, undefined, baseUrl || undefined).then((list) => {
      setModels(list)
      if (list.length > 0 && !model) setModel(list[0])
    })
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, string | undefined> = {
        model: model || undefined,
        alias: alias.trim() || undefined,
      }
      if (needsUrl) payload.baseUrl = baseUrl
      if (newKey.length >= 8) payload.apiKey = newKey
      const res = await fetch(`/api/user/api-keys/${encodeURIComponent(savedKey.provider)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await res.json().catch(() => ({}))
      if (body.error === 'INVALID_BASE_URL') throw new Error(t('byok.baseUrlRequired'))
      if (!res.ok) throw new Error(body.message ?? body.error ?? t('common.error'))
    },
    onSuccess: () => {
      toast.success(t('byok.updated', { name: displayName(savedKey.provider) }))
      onInvalidate()
      onDone()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  async function testModel() {
    const keyToUse = newKey.length >= 8 ? newKey : ''
    if (!keyToUse && !model) return
    if (!keyToUse) {
      toast.info(t('byok.testHint'))
      return
    }
    setTesting(true)
    setTestResult(null)
    try {
      const res = await postKey('test-model', {
        provider: savedKey.provider,
        key: keyToUse,
        model,
        baseUrl: needsUrl ? baseUrl : undefined,
      })
      setTestResult(await res.json())
    } catch {
      setTestResult({ ok: false, error: t('byok.contactError') })
    } finally {
      setTesting(false)
    }
  }

  const showModelDropdown = !manualModel && models.length > 0
  const showModelInput = manualModel || models.length === 0

  return (
    <div className="mb-4 space-y-3 rounded-xl bg-surface-subtle p-4">
      <p className="text-[13px] font-medium text-foreground">
        {t('byok.editLabel', { name: displayName(savedKey.provider) })}
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`edit-alias-${savedKey.provider}`} className={fieldLabel}>
            {t('byok.aliasLabel')}
          </Label>
          <Input
            id={`edit-alias-${savedKey.provider}`}
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            placeholder={t('byok.aliasPlaceholder')}
          />
        </div>
        {needsUrl && (
          <div className="space-y-1">
            <Label htmlFor={`edit-baseurl-${savedKey.provider}`} className={fieldLabel}>
              {t('byok.apiUrl')}
            </Label>
            <Input
              id={`edit-baseurl-${savedKey.provider}`}
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value.trim())}
              placeholder="https://api.example.com/v1"
            />
          </div>
        )}
      </div>

      <div className="space-y-1">
        <Label htmlFor={`edit-model-${savedKey.provider}`} className={fieldLabel}>
          {t('byok.model')}
        </Label>
        {showModelDropdown ? (
          <Select value={model} onValueChange={setModel}>
            <SelectTrigger id={`edit-model-${savedKey.provider}`}>
              <SelectValue placeholder={t('byok.choose')} />
            </SelectTrigger>
            <SelectContent>
              {models.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : showModelInput ? (
          <Input
            id={`edit-model-${savedKey.provider}`}
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="e.g. MiniMax-M2.7"
          />
        ) : (
          <div className="flex items-center gap-2 py-1 text-xs text-muted-foreground">
            <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
            {t('common.loading')}
          </div>
        )}
      </div>

      <div className="space-y-1">
        <Label htmlFor={`edit-key-${savedKey.provider}`} className={fieldLabel}>
          {t('byok.newKey')}{' '}
          <span className="font-normal text-muted-foreground">{t('byok.newKeyHint')}</span>
        </Label>
        <Input
          id={`edit-key-${savedKey.provider}`}
          type="password"
          autoComplete="off"
          value={newKey}
          onChange={(e) => {
            setNewKey(e.target.value)
            setTestResult(null)
          }}
          placeholder={t('byok.keyPlaceholder')}
        />
      </div>

      {testResult && (
        <p
          role="status"
          className={cn(
            'flex flex-wrap items-center gap-2 text-[13px]',
            testResult.ok ? 'text-muted-foreground' : 'text-destructive',
          )}
        >
          <SettingsPill dot tone={testResult.ok ? 'success' : 'destructive'}>
            {testResult.ok ? t('byok.operational') : t('byok.testFailed')}
          </SettingsPill>
          <span>
            {testResult.ok
              ? `${testResult.latency ? `${testResult.latency} ms` : ''}${testResult.reply ? ` · ${testResult.reply}` : ''}`
              : (testResult.error ?? t('common.error'))}
          </span>
        </p>
      )}

      <div className="flex items-center justify-end gap-1.5 pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!newKey || newKey.length < 8 || testing}
          onClick={testModel}
        >
          {testing ? (
            <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
          ) : (
            <FlaskConical className="size-3.5" />
          )}
          {t('byok.test')}
        </Button>
        <Button
          type="button"
          variant="ink"
          size="sm"
          className="rounded-full px-3.5"
          disabled={saveMutation.isPending}
          onClick={() => saveMutation.mutate()}
        >
          {saveMutation.isPending ? (
            <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
          ) : (
            t('byok.saveChanges')
          )}
        </Button>
      </div>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────
export function ByokSettingsPanel() {
  const { t } = useLanguage()
  const queryClient = useQueryClient()

  const [provider, setProvider] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [alias, setAlias] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [model, setModel] = useState('')
  const [models, setModels] = useState<string[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [keyOk, setKeyOk] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [editingProvider, setEditingProvider] = useState<string | null>(null)

  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{
    ok: boolean
    latency?: number
    reply?: string
    error?: string
  } | null>(null)

  const { data, isLoading, error } = useQuery({
    queryKey: ['user', 'api-keys'],
    queryFn: loadKeys,
  })

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['user', 'api-keys'] })
  }, [queryClient])

  async function onProviderChange(p: string) {
    setProvider(p)
    setApiKey('')
    setBaseUrl(getDefaultBaseUrl(p))
    setKeyOk(false)
    setTestResult(null)
    setModel('')
    setModels([])
  }

  async function refreshModels(p: string, key: string, _baseUrl?: string) {
    if (!p || key.length < 8 || MANUAL_MODEL_PROVIDERS.has(p)) return
    const effectiveBaseUrl = _baseUrl ?? (NEEDS_BASE_URL.has(p) ? baseUrl : undefined)
    setLoadingModels(true)
    try {
      const list = await fetchModelsFromServer(p, key, effectiveBaseUrl)
      if (list.length > 0) {
        setModels(list)
        if (!model) setModel(list[0])
      }
    } finally {
      setLoadingModels(false)
    }
  }

  async function verifyKey() {
    if (!provider || apiKey.length < 8) return
    if (NEEDS_BASE_URL.has(provider) && !baseUrl) {
      toast.error(t('byok.baseUrlRequired'))
      return
    }
    setVerifying(true)
    setTestResult(null)
    try {
      const res = await postKey('verify', {
        provider,
        key: apiKey,
        baseUrl: NEEDS_BASE_URL.has(provider) ? baseUrl : undefined,
      })
      const body = await res.json()
      if (res.ok && body.valid) {
        setKeyOk(true)
        if (Array.isArray(body.models) && body.models.length > 0) {
          setModels(body.models)
          if (!model) setModel(body.models[0])
        }
        toast.success(t('byok.keyValid'))
      } else {
        setKeyOk(false)
        toast.error(body.message ?? t('byok.keyInvalid'))
      }
    } catch {
      setKeyOk(false)
      toast.error(t('byok.verifyError'))
    } finally {
      setVerifying(false)
    }
  }

  async function testModel() {
    if (!provider || apiKey.length < 8 || !model) return
    setTesting(true)
    setTestResult(null)
    try {
      const res = await postKey('test-model', {
        provider,
        key: apiKey,
        model,
        baseUrl: NEEDS_BASE_URL.has(provider) ? baseUrl : undefined,
      })
      setTestResult(await res.json())
    } catch {
      setTestResult({ ok: false, error: t('byok.contactError') })
    } finally {
      setTesting(false)
    }
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, string | undefined> = {
        provider,
        apiKey,
        model: model || undefined,
        alias: alias.trim() || undefined,
      }
      if (NEEDS_BASE_URL.has(provider)) payload.baseUrl = baseUrl
      const res = await fetch('/api/user/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.message ?? body.error ?? t('common.error'))
    },
    onSuccess: () => {
      toast.success(t('byok.keySaved', { name: displayName(provider) }))
      setProvider('')
      setApiKey('')
      setAlias('')
      setBaseUrl('')
      setModel('')
      setModels([])
      setKeyOk(false)
      setTestResult(null)
      invalidate()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const toggleMutation = useMutation({
    mutationFn: async ({ p, isActive }: { p: string; isActive: boolean }) => {
      const res = await fetch(`/api/user/api-keys/${encodeURIComponent(p)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive }),
      })
      if (!res.ok) throw new Error(t('common.error'))
    },
    onSuccess: invalidate,
    onError: () => toast.error(t('byokSettings.error')),
  })

  const deleteMutation = useMutation({
    mutationFn: async (p: string) => {
      const res = await fetch(`/api/user/api-keys/${encodeURIComponent(p)}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(t('common.error'))
    },
    onSuccess: () => {
      toast.success(t('byok.keyDeleted'))
      invalidate()
    },
    onError: () => toast.error(t('byokSettings.error')),
  })

  const allowed = data?.allowedProviders ?? []
  const keys = data?.keys ?? []
  const activeKey = keys.find((k) => k.isActive)
  const saveDisabled =
    !provider ||
    apiKey.length < 8 ||
    saveMutation.isPending ||
    (NEEDS_BASE_URL.has(provider) && baseUrl.length < 4)
  const canTest = provider && apiKey.length >= 8 && model.length > 0
  const showModelDropdown = !MANUAL_MODEL_PROVIDERS.has(provider) && models.length > 0
  const showModelInput =
    !!provider && (MANUAL_MODEL_PROVIDERS.has(provider) || (!loadingModels && models.length === 0))

  if (isLoading || error) {
    return (
      <SettingsGroup
        id="byok"
        title={t('byokSettings.title')}
        description={t('byokSettings.description')}
      >
        {isLoading ? (
          <div className="flex items-center gap-2 py-4 text-[13px] text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
            {t('byokSettings.loading')}
          </div>
        ) : (
          <p className="py-4 text-[13px] text-destructive">{t('byokSettings.loadError')}</p>
        )}
      </SettingsGroup>
    )
  }

  return (
    <SettingsGroup
      id="byok"
      title={t('byokSettings.title')}
      description={t('byokSettings.description')}
    >
      {/* Which source answers right now: the user's own key or the provider set up by the administrator. */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">
            {t('appViews.settings.ai.currentSource')}
          </p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
            {activeKey ? (
              <>
                <span className="text-foreground">{displayName(activeKey.provider)}</span>
                {activeKey.model && (
                  <>
                    {' '}
                    · <code className="font-mono text-xs">{activeKey.model}</code>
                  </>
                )}
                {activeKey.alias && <> · {activeKey.alias}</>}
              </>
            ) : (
              t('appViews.settings.ai.usingServerProvider')
            )}
          </p>
        </div>
        <SettingsPill dot tone={activeKey ? 'success' : 'neutral'}>
          {activeKey
            ? t('appViews.settings.ai.ownKeyPill')
            : t('appViews.settings.ai.serverProviderPill')}
        </SettingsPill>
      </div>

      {
        <>
          {keys.map((key) => (
            <div key={key.provider}>
              <div className="group flex items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {displayName(key.provider)}
                    </span>
                    <SettingsPill dot tone={key.isActive ? 'success' : 'neutral'}>
                      {key.isActive
                        ? t('appViews.settings.ai.keyActive')
                        : t('appViews.settings.ai.keyInactive')}
                    </SettingsPill>
                  </div>
                  {(key.model || key.alias) && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                      {key.model && <code className="font-mono">{key.model}</code>}
                      {key.alias && <span>{key.alias}</span>}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('byok.editLabel', { name: displayName(key.provider) })}
                    title={t('byok.editLabel', { name: displayName(key.provider) })}
                    aria-pressed={editingProvider === key.provider}
                    className={cn(
                      'text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100',
                      editingProvider === key.provider && 'bg-accent text-foreground opacity-100',
                    )}
                    onClick={() =>
                      setEditingProvider(editingProvider === key.provider ? null : key.provider)
                    }
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('byok.confirmDelete', { name: displayName(key.provider) })}
                    title={t('common.delete')}
                    className="text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100"
                    disabled={deleteMutation.isPending}
                    onClick={() => {
                      if (confirm(t('byok.confirmDelete', { name: displayName(key.provider) })))
                        deleteMutation.mutate(key.provider)
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                  <Switch
                    className="ms-1.5"
                    aria-label={displayName(key.provider)}
                    checked={key.isActive}
                    onCheckedChange={(checked) =>
                      toggleMutation.mutate({ p: key.provider, isActive: checked })
                    }
                    disabled={toggleMutation.isPending}
                  />
                </div>
              </div>
              {editingProvider === key.provider && (
                <EditKeyForm
                  savedKey={key}
                  onDone={() => setEditingProvider(null)}
                  onInvalidate={invalidate}
                />
              )}
            </div>
          ))}

          <div className="space-y-4 py-5">
            <div>
              <p className="text-sm font-medium text-foreground">
                {keys.length > 0 ? t('byok.addOrReplace') : t('byok.connectProvider')}
              </p>
              {keys.length === 0 && (
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  {t('byokSettings.empty')}
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="byok-provider" className={fieldLabel}>
                  {t('byokSettings.provider')}
                </Label>
                <Select
                  value={provider}
                  onValueChange={onProviderChange}
                  disabled={saveMutation.isPending}
                >
                  <SelectTrigger id="byok-provider" className="w-full">
                    <SelectValue placeholder={t('byok.chooseProvider')} />
                  </SelectTrigger>
                  <SelectContent>
                    {allowed.map((p) => (
                      <SelectItem key={p} value={p}>
                        <span className="font-medium">{displayName(p)}</span>
                        {providerHint(p) && (
                          <span className="ms-2 text-xs text-muted-foreground">
                            {providerHint(p)}
                          </span>
                        )}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="byok-alias" className={fieldLabel}>
                  {t('byok.aliasLabel')}{' '}
                  <span className="font-normal text-muted-foreground">{t('byok.optional')}</span>
                </Label>
                <Input
                  id="byok-alias"
                  value={alias}
                  onChange={(e) => setAlias(e.target.value)}
                  placeholder={t('byok.aliasPlaceholder')}
                  disabled={saveMutation.isPending}
                />
              </div>
            </div>

            {NEEDS_BASE_URL.has(provider) && (
              <div className="space-y-1.5">
                <Label htmlFor="byok-baseurl" className={fieldLabel}>
                  {t('byok.apiUrl')}
                </Label>
                <Input
                  id="byok-baseurl"
                  dir="ltr"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value.trim())}
                  placeholder="https://api.example.com/v1"
                  disabled={saveMutation.isPending}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="byok-key" className={fieldLabel}>
                  {t('byok.apiKey')}
                </Label>
                {apiKey.length >= 8 && (
                  <SettingsPill dot tone={keyOk ? 'success' : 'neutral'}>
                    {keyOk
                      ? t('appViews.settings.ai.keyVerified')
                      : t('appViews.settings.ai.keyNotVerified')}
                  </SettingsPill>
                )}
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input
                    id="byok-key"
                    type="password"
                    autoComplete="off"
                    value={apiKey}
                    dir="ltr"
                    onChange={(e) => {
                      const val = e.target.value
                      setApiKey(val)
                      setKeyOk(false)
                      setTestResult(null)
                      refreshModels(provider, val, baseUrl)
                    }}
                    placeholder="sk-..."
                    disabled={saveMutation.isPending}
                    className={cn('pe-8', keyOk && 'border-success/60')}
                  />
                  {keyOk && (
                    <CheckCircle2 className="pointer-events-none absolute end-2.5 top-1/2 size-3.5 -translate-y-1/2 text-success" />
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!provider || apiKey.length < 8 || verifying}
                  onClick={verifyKey}
                  className={cn('shrink-0', keyOk && 'text-success')}
                >
                  {verifying ? (
                    <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                  ) : keyOk ? (
                    <CheckCircle2 className="size-3.5" />
                  ) : null}
                  {t('byok.verify')}
                </Button>
              </div>
            </div>

            {provider && (
              <div className="space-y-1.5">
                <Label htmlFor="byok-model" className={fieldLabel}>
                  {t('byok.model')}
                </Label>
                {loadingModels ? (
                  <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
                    <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
                    {t('byok.fetchingModels')}
                  </div>
                ) : showModelDropdown ? (
                  <Select
                    value={model}
                    onValueChange={(v) => {
                      setModel(v)
                      setTestResult(null)
                    }}
                    disabled={saveMutation.isPending}
                  >
                    <SelectTrigger id="byok-model" className="w-full">
                      <SelectValue placeholder={t('byok.chooseModel')} />
                    </SelectTrigger>
                    <SelectContent>
                      {models.map((m) => (
                        <SelectItem key={m} value={m}>
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : showModelInput ? (
                  <Input
                    id="byok-model"
                    value={model}
                    onChange={(e) => {
                      setModel(e.target.value)
                      setTestResult(null)
                    }}
                    placeholder="e.g. gpt-4o-mini, MiniMax-M2.7"
                    disabled={saveMutation.isPending}
                  />
                ) : null}
              </div>
            )}

            {testResult && (
              <div role="status" className="flex flex-wrap items-start gap-2 text-[13px]">
                <SettingsPill dot tone={testResult.ok ? 'success' : 'destructive'}>
                  {testResult.ok ? t('byok.modelOperational') : t('byok.testFailed')}
                </SettingsPill>
                {testResult.ok ? (
                  <span className="text-muted-foreground tabular-nums">
                    {testResult.latency ? `${testResult.latency} ms` : null}
                    {testResult.reply && (
                      <span className="ms-1 font-mono text-xs">
                        · {t('byok.reply')} {testResult.reply}
                      </span>
                    )}
                  </span>
                ) : (
                  testResult.error && <span className="text-destructive">{testResult.error}</span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canTest || testing || saveMutation.isPending}
                onClick={testModel}
              >
                {testing ? (
                  <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <FlaskConical className="size-3.5" />
                )}
                {t('byok.test')}
              </Button>
              <Button
                type="button"
                variant="ink"
                size="sm"
                className="rounded-full px-3.5"
                disabled={saveDisabled}
                onClick={() => saveMutation.mutate()}
              >
                {saveMutation.isPending && (
                  <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                )}
                {provider
                  ? t('byok.saveWithName', { name: displayName(provider) })
                  : t('byok.save')}
              </Button>
            </div>
          </div>
        </>
      }
    </SettingsGroup>
  )
}
