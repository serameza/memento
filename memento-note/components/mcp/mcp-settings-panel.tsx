'use client'

import { useState, useTransition } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useLanguage } from '@/lib/i18n'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Key,
  Plus,
  Copy,
  Check,
  Trash2,
  Ban,
  Loader2,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react'
import {
  generateMcpKey,
  revokeMcpKey,
  deleteMcpKey,
  type McpKeyInfo,
  type McpServerStatus,
} from '@/app/actions/mcp-keys'
import { Button } from '@/components/ui/button'
import { ViewEmpty, segmentClass, segmentedTrackClass } from '@/components/view-header'
import { SettingsGroup, SettingsRow, SettingsPill } from '@/components/settings/settings-rows'
import { cn } from '@/lib/utils'

/**
 * Settings → MCP: connect an AI tool (Claude Code, Claude, Cursor, VS Code, Codex, n8n…) to
 * the user's notes. Three things, in the order the user needs them: the server address,
 * an access key, then copy-paste instructions for their tool. A key created on this page is
 * inserted into the instructions until the page is left (it cannot be read again later).
 * Client instructions checked against each tool's documentation in November 2026.
 */
interface McpSettingsPanelProps {
  initialKeys: McpKeyInfo[]
  serverStatus: McpServerStatus
}

type ClientId = 'claude-code' | 'claude-app' | 'cursor' | 'vscode' | 'codex' | 'other'
const CLIENTS: ClientId[] = ['claude-code', 'claude-app', 'cursor', 'vscode', 'codex', 'other']

export function McpSettingsPanel({ initialKeys, serverStatus }: McpSettingsPanelProps) {
  const { t } = useLanguage()
  const [keys, setKeys] = useState<McpKeyInfo[]>(initialKeys)
  const [createOpen, setCreateOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [newKey, setNewKey] = useState<{ raw: string; name: string } | null>(null)
  const [keyDialogOpen, setKeyDialogOpen] = useState(false)

  const handleGenerate = (name: string) => {
    startTransition(async () => {
      try {
        const result = await generateMcpKey(name)
        setCreateOpen(false)
        setNewKey({ raw: result.rawKey, name: result.info.name })
        setKeyDialogOpen(true)
        setKeys((prev) => [
          {
            shortId: result.info.shortId,
            name: result.info.name,
            userId: '',
            userName: '',
            active: true,
            createdAt: new Date().toISOString(),
            lastUsedAt: null,
          },
          ...prev,
        ])
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t('mcpSettings.apiKeys.errors.generate'))
      }
    })
  }

  const handleRevoke = (shortId: string) => {
    if (!confirm(t('mcpSettings.apiKeys.confirmRevoke'))) return
    startTransition(async () => {
      try {
        await revokeMcpKey(shortId)
        setKeys((prev) => prev.map((k) => (k.shortId === shortId ? { ...k, active: false } : k)))
        toast.success(t('toast.operationSuccess'))
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t('mcpSettings.apiKeys.errors.revoke'))
      }
    })
  }

  const handleDelete = (shortId: string) => {
    if (!confirm(t('mcpSettings.apiKeys.confirmDelete'))) return
    startTransition(async () => {
      try {
        await deleteMcpKey(shortId)
        setKeys((prev) => prev.filter((k) => k.shortId !== shortId))
        toast.success(t('toast.operationSuccess'))
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t('mcpSettings.apiKeys.errors.delete'))
      }
    })
  }

  return (
    <div className="space-y-12">
      {/* ── What this page is for ── */}
      <SettingsGroup
        title={t('mcpSettings.intro.title')}
        description={t('mcpSettings.intro.description')}
        bare
      >
        {null}
      </SettingsGroup>

      {/* ── 1. Server address ── */}
      <SettingsGroup
        title={t('mcpSettings.server.title')}
        description={t('mcpSettings.server.description')}
      >
        <SettingsRow
          label={t('mcpSettings.server.address')}
          stack
          control={
            <div className="flex w-full items-center gap-2">
              <code
                dir="ltr"
                className="min-w-0 flex-1 truncate rounded-lg bg-surface-subtle px-3 py-2 font-mono text-[13px] text-foreground"
              >
                {serverStatus.url}
              </code>
              <CopyButton text={serverStatus.url} label={t('mcpSettings.copy')} />
            </div>
          }
        />
        <SettingsRow
          label={t('mcpSettings.server.status')}
          description={serverStatus.reachable ? undefined : t('mcpSettings.server.unavailableHint')}
          control={
            <SettingsPill dot tone={serverStatus.reachable ? 'success' : 'neutral'}>
              {serverStatus.reachable
                ? t('mcpSettings.server.available')
                : t('mcpSettings.server.unavailable')}
            </SettingsPill>
          }
        />
      </SettingsGroup>

      {/* ── 2. Access keys ── */}
      <SettingsGroup
        title={t('mcpSettings.apiKeys.title')}
        description={t('mcpSettings.apiKeys.description')}
        actions={
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button type="button" variant="ink" size="sm" className="rounded-full px-3.5">
                <Plus className="size-3.5" />
                {t('mcpSettings.apiKeys.generate')}
              </Button>
            </DialogTrigger>
            <CreateKeyDialog onGenerate={handleGenerate} isPending={isPending} />
          </Dialog>
        }
      >
        {keys.length === 0 ? (
          <ViewEmpty className="py-10" icon={<Key />} title={t('mcpSettings.apiKeys.empty')} />
        ) : (
          keys.map((k) => (
            <KeyRow
              key={k.shortId}
              keyInfo={k}
              onRevoke={handleRevoke}
              onDelete={handleDelete}
              isPending={isPending}
            />
          ))
        )}
      </SettingsGroup>

      {/* ── 3. Connect a tool ── */}
      <ClientSetup url={serverStatus.url} apiKey={newKey?.raw ?? null} />

      {/* ── What the tool can do ── */}
      <SettingsGroup
        title={t('mcpSettings.capabilities.title')}
        description={t('mcpSettings.capabilities.description')}
      >
        <ul className="space-y-2 py-4 text-[13px] leading-relaxed text-foreground">
          {(['read', 'write', 'organize', 'memory', 'delete'] as const).map((item) => (
            <li key={item} className="flex gap-2">
              <span
                aria-hidden
                className="mt-[7px] size-1.5 shrink-0 rounded-full bg-muted-foreground/50"
              />
              <span>{t(`mcpSettings.capabilities.${item}`)}</span>
            </li>
          ))}
        </ul>
        <div className="flex gap-2 py-4 text-[13px] leading-relaxed text-muted-foreground">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <p>{t('mcpSettings.capabilities.warning')}</p>
        </div>
        <div className="py-3.5">
          <a
            href="https://modelcontextprotocol.io/docs/getting-started/intro"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[13px] font-medium text-foreground underline decoration-border underline-offset-2 hover:decoration-foreground"
          >
            {t('mcpSettings.capabilities.learnMore')}
            <ExternalLink className="size-3" aria-hidden />
          </a>
        </div>
      </SettingsGroup>

      {/* ── The new key, shown once ── */}
      <Dialog open={keyDialogOpen} onOpenChange={setKeyDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('mcpSettings.createDialog.successTitle')}</DialogTitle>
            <DialogDescription>
              {t('mcpSettings.createDialog.successDescription')}
            </DialogDescription>
          </DialogHeader>
          {newKey && (
            <div className="space-y-2">
              <Label className="text-xs font-medium text-muted-foreground">{newKey.name}</Label>
              <div className="flex items-center gap-2">
                <code
                  dir="ltr"
                  className="flex-1 break-all rounded-md bg-muted px-3 py-2 font-mono text-xs text-foreground"
                >
                  {newKey.raw}
                </code>
                <CopyButton text={newKey.raw} label={t('mcpSettings.copy')} />
              </div>
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                {t('mcpSettings.createDialog.insertedHint')}
              </p>
            </div>
          )}
          <DialogFooter>
            <Button type="button" onClick={() => setKeyDialogOpen(false)}>
              {t('mcpSettings.createDialog.done')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function CopyButton({
  text,
  label,
  className,
}: {
  text: string
  label: string
  className?: string
}) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className={cn('shrink-0', className)}
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }}
      aria-label={label}
      title={label}
    >
      {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
    </Button>
  )
}

function CreateKeyDialog({
  onGenerate,
  isPending,
}: {
  onGenerate: (name: string) => void
  isPending: boolean
}) {
  const [name, setName] = useState('')
  const { t } = useLanguage()

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t('mcpSettings.createDialog.title')}</DialogTitle>
        <DialogDescription>{t('mcpSettings.createDialog.description')}</DialogDescription>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onGenerate(name)
        }}
        className="space-y-4"
      >
        <div>
          <Label htmlFor="key-name" className="text-xs font-medium text-muted-foreground">
            {t('mcpSettings.createDialog.nameLabel')}
          </Label>
          <Input
            id="key-name"
            placeholder={t('mcpSettings.createDialog.namePlaceholder')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-2"
            autoFocus
          />
        </div>
        <DialogFooter>
          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
            ) : (
              <Key className="size-3.5" />
            )}
            {isPending
              ? t('mcpSettings.createDialog.generating')
              : t('mcpSettings.createDialog.generate')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

function KeyRow({
  keyInfo,
  onRevoke,
  onDelete,
  isPending,
}: {
  keyInfo: McpKeyInfo
  onRevoke: (shortId: string) => void
  onDelete: (shortId: string) => void
  isPending: boolean
}) {
  const { t, language } = useLanguage()
  const formatDate = (iso: string | null) => {
    if (!iso) return t('mcpSettings.apiKeys.never')
    return new Date(iso).toLocaleDateString(language, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }

  return (
    <div className="flex items-center justify-between gap-3 py-3.5">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">{keyInfo.name}</span>
          <SettingsPill dot tone={keyInfo.active ? 'success' : 'neutral'}>
            {keyInfo.active ? t('mcpSettings.apiKeys.active') : t('mcpSettings.apiKeys.revoked')}
          </SettingsPill>
        </div>
        <div className="flex flex-wrap gap-x-3 text-xs tabular-nums text-muted-foreground">
          <span>
            {t('mcpSettings.apiKeys.createdAt')} {formatDate(keyInfo.createdAt)}
          </span>
          <span>
            {t('mcpSettings.apiKeys.lastUsed')} {formatDate(keyInfo.lastUsedAt)}
          </span>
        </div>
      </div>
      <div className="shrink-0">
        {keyInfo.active ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onRevoke(keyInfo.shortId)}
            disabled={isPending}
            className="text-muted-foreground"
          >
            <Ban className="size-3.5" />
            {t('mcpSettings.apiKeys.revoke')}
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onDelete(keyInfo.shortId)}
            disabled={isPending}
            className="text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="size-3.5" />
            {t('mcpSettings.apiKeys.delete')}
          </Button>
        )}
      </div>
    </div>
  )
}

/** One code block to paste, with its own copy button. */
function Snippet({ code, label }: { code: string; label?: string }) {
  const { t } = useLanguage()
  return (
    <div>
      {label && <p className="mb-1.5 text-[12px] font-medium text-muted-foreground">{label}</p>}
      <div className="relative">
        <pre
          dir="ltr"
          className="overflow-x-auto rounded-xl bg-surface-subtle p-3.5 pe-12 font-mono text-xs leading-relaxed text-foreground"
        >
          <code>{code}</code>
        </pre>
        <CopyButton
          text={code}
          label={t('mcpSettings.copy')}
          className="absolute end-2 top-2 size-8 bg-card"
        />
      </div>
    </div>
  )
}

function ClientSetup({ url, apiKey }: { url: string; apiKey: string | null }) {
  const { t } = useLanguage()
  const [client, setClient] = useState<ClientId>('claude-code')
  const key = apiKey ?? t('mcpSettings.setup.keyPlaceholder')
  const bearer = `Bearer ${key}`

  const content: Record<
    ClientId,
    { steps: string[]; snippets: { label?: string; code: string }[] }
  > = {
    'claude-code': {
      steps: [t('mcpSettings.clients.claudeCode.step1'), t('mcpSettings.clients.claudeCode.step2')],
      snippets: [
        {
          code: `claude mcp add --transport http --scope user memento ${url} \\\n  --header "Authorization: ${bearer}"`,
        },
      ],
    },
    'claude-app': {
      steps: [
        t('mcpSettings.clients.claudeApp.step1'),
        t('mcpSettings.clients.claudeApp.step2'),
        t('mcpSettings.clients.claudeApp.step3'),
        t('mcpSettings.clients.claudeApp.step4'),
      ],
      snippets: [
        { label: t('mcpSettings.clients.claudeApp.urlLabel'), code: url },
        { label: t('mcpSettings.clients.claudeApp.headerLabel'), code: bearer },
      ],
    },
    cursor: {
      steps: [t('mcpSettings.clients.cursor.step1'), t('mcpSettings.clients.cursor.step2')],
      snippets: [
        {
          label: '~/.cursor/mcp.json',
          code: JSON.stringify(
            { mcpServers: { memento: { url, headers: { Authorization: bearer } } } },
            null,
            2,
          ),
        },
      ],
    },
    vscode: {
      steps: [t('mcpSettings.clients.vscode.step1'), t('mcpSettings.clients.vscode.step2')],
      snippets: [
        {
          label: '.vscode/mcp.json',
          code: JSON.stringify(
            {
              inputs: [
                {
                  type: 'promptString',
                  id: 'memento-key',
                  description: t('mcpSettings.clients.vscode.inputLabel'),
                  password: true,
                },
              ],
              servers: {
                memento: {
                  type: 'http',
                  url,
                  headers: { Authorization: 'Bearer ${input:memento-key}' },
                },
              },
            },
            null,
            2,
          ),
        },
      ],
    },
    codex: {
      steps: [t('mcpSettings.clients.codex.step1'), t('mcpSettings.clients.codex.step2')],
      snippets: [
        {
          label: '~/.codex/config.toml',
          code: `[mcp_servers.memento]\nurl = "${url}"\nbearer_token_env_var = "MEMENTO_MCP_KEY"`,
        },
        { label: t('mcpSettings.clients.codex.envLabel'), code: `export MEMENTO_MCP_KEY="${key}"` },
      ],
    },
    other: {
      steps: [t('mcpSettings.clients.other.step1'), t('mcpSettings.clients.other.step2')],
      snippets: [
        {
          code: `URL:            ${url}\nTransport:      Streamable HTTP\nAuthorization:  ${bearer}\n(${t('mcpSettings.clients.other.orHeader')} x-api-key: ${key})`,
        },
        {
          label: t('mcpSettings.clients.other.testLabel'),
          code: `curl -s ${url} \\\n  -H "Authorization: ${bearer}" \\\n  -H "Content-Type: application/json" \\\n  -H "Accept: application/json, text/event-stream" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}'`,
        },
      ],
    },
  }

  const labels: Record<ClientId, string> = {
    'claude-code': 'Claude Code',
    'claude-app': t('mcpSettings.clients.claudeApp.tab'),
    cursor: 'Cursor',
    vscode: 'VS Code',
    codex: 'Codex',
    other: t('mcpSettings.clients.other.tab'),
  }
  const current = content[client]

  return (
    <SettingsGroup
      title={t('mcpSettings.setup.title')}
      description={
        apiKey ? t('mcpSettings.setup.descriptionWithKey') : t('mcpSettings.setup.description')
      }
    >
      <div className="py-4">
        <div
          role="tablist"
          aria-label={t('mcpSettings.setup.title')}
          className={cn(segmentedTrackClass, 'max-w-full overflow-x-auto')}
        >
          {CLIENTS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={client === id}
              className={cn(segmentClass(client === id), 'shrink-0')}
              onClick={() => setClient(id)}
            >
              {labels[id]}
            </button>
          ))}
        </div>

        <div role="tabpanel" className="mt-5 space-y-4">
          <ol className="list-decimal space-y-1.5 ps-5 text-[13px] leading-relaxed text-foreground marker:text-muted-foreground">
            {current.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          {current.snippets.map((s, i) => (
            <Snippet key={`${client}-${i}`} code={s.code} label={s.label} />
          ))}
          {client === 'claude-app' && (
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              {t('mcpSettings.clients.claudeApp.note')}
            </p>
          )}
        </div>
      </div>
    </SettingsGroup>
  )
}
