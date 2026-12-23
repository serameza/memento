'use client'

import { useState, useMemo, type ReactNode } from 'react'
import { Note } from '@/lib/types'
import { formatDistanceToNow } from 'date-fns'
import { fr } from 'date-fns/locale/fr'
import { enUS } from 'date-fns/locale/en-US'
import { faIR } from 'date-fns/locale/fa-IR'
import { formatAbsoluteDateLocalized } from '@/lib/utils/format-localized-date'
import { X, Trash2, RotateCcw, Loader2, Check, History as HistoryIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import { useNotebooks } from '@/context/notebooks-context'
import { NoteHistoryModal } from './note-history-modal'
import { NoteNetworkTab } from './note-network-tab'
import { NoteEditorPropertiesPanel } from './structured-views/note-editor-properties-panel'
import {
  enableNoteHistory,
  commitNoteHistory,
  getNoteHistory,
  deleteNoteHistoryEntry,
  restoreNoteVersion,
} from '@/app/actions/notes'
import { emitNoteChange } from '@/lib/note-change-sync'
import { useEffect } from 'react'

type Tab = 'info' | 'versions' | 'network'

interface NoteDocumentInfoPanelProps {
  note: Note
  content: string
  onClose?: () => void
  onNoteRestored?: (note: Note) => void
  /** Inside the note inspector: no own tabs or close button; info then versions, stacked. */
  embedded?: boolean
}

function getLocale(lang: string) {
  if (lang === 'fr') return fr
  if (lang === 'fa') return faIR
  return enUS
}

function wordCount(text: string) {
  return text
    .replace(/<[^>]+>/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length
}

function charCount(text: string) {
  return text.replace(/<[^>]+>/g, '').length
}

function equationCount(text: string) {
  const block = (text.match(/\$\$[\s\S]+?\$\$/g) || []).length
  const inline = (text.match(/\$[^$\n]+?\$/g) || []).length
  return block + inline
}

function imageCount(text: string) {
  const md = (text.match(/!\[[^\]]*\]\([^)]+\)/g) || []).length
  const html = (text.match(/<img\s/gi) || []).length
  return md + html
}

export function NoteDocumentInfoPanel({
  note,
  content,
  onClose,
  onNoteRestored,
  embedded = false,
}: NoteDocumentInfoPanelProps) {
  const { t, language } = useLanguage()
  const { notebooks } = useNotebooks()
  const [activeTab, setActiveTab] = useState<Tab>('info')
  const [showHistory, setShowHistory] = useState(false)
  const [historyEnabled, setHistoryEnabled] = useState(note.historyEnabled ?? false)
  const [isSavingVersion, setIsSavingVersion] = useState(false)
  const [versionSaved, setVersionSaved] = useState(false)
  const [historyEntries, setHistoryEntries] = useState<any[]>([])
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [isDeleting, setIsDeleting] = useState<string | null>(null)
  const [isRestoring, setIsRestoring] = useState<string | null>(null)
  const locale = getLocale(language)

  const displayNoteType = useMemo(() => {
    if (note.sourceUrl) return t('notes.noteTypes.clip')
    const map: Record<string, string> = {
      richtext: t('notes.noteTypes.richtext'),
      markdown: t('notes.noteTypes.markdown'),
      text: t('notes.noteTypes.text'),
      checklist: t('notes.noteTypes.checklist'),
    }
    return map[note.type] || note.type
  }, [t, note.type, note.sourceUrl])

  useEffect(() => {
    if ((embedded || activeTab === 'versions') && historyEnabled) {
      loadHistory()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadHistory reads only note.id
  }, [embedded, activeTab, historyEnabled, note.id])

  const loadHistory = async () => {
    setIsLoadingHistory(true)
    try {
      const entries = await getNoteHistory(note.id, 50)
      setHistoryEntries(entries)
    } catch (e) {
      console.error(e)
    } finally {
      setIsLoadingHistory(false)
    }
  }

  const handleDeleteVersion = async (entryId: string) => {
    if (!confirm(t('documentInfo.deleteVersionConfirm'))) return
    setIsDeleting(entryId)
    try {
      await deleteNoteHistoryEntry(note.id, entryId)
      setHistoryEntries((prev) => prev.filter((e) => e.id !== entryId))
    } catch (e) {
      console.error(e)
    } finally {
      setIsDeleting(null)
    }
  }

  const handleRestoreVersion = async (entryId: string) => {
    setIsRestoring(entryId)
    try {
      const restored = await restoreNoteVersion(note.id, entryId)
      onNoteRestored?.(restored)
      loadHistory()
    } catch (e) {
      console.error(e)
    } finally {
      setIsRestoring(null)
    }
  }

  const notebook = useMemo(
    () => notebooks.find((nb) => nb.id === note.notebookId),
    [notebooks, note.notebookId],
  )

  const words = useMemo(() => wordCount(content), [content])
  const chars = useMemo(() => charCount(content), [content])
  const equations = useMemo(() => equationCount(content), [content])
  const images = useMemo(() => imageCount(content), [content])

  const createdAt = note.createdAt ? new Date(note.createdAt as unknown as string) : null
  const updatedAt = note.contentUpdatedAt
    ? new Date(note.contentUpdatedAt as unknown as string)
    : null

  const metaRow = (label: string, value: ReactNode, key?: string) => (
    <div key={key ?? label} className="flex items-baseline gap-3 px-2 py-1.5">
      <dt className="w-24 shrink-0 text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 text-[13px] text-foreground">{value}</dd>
    </div>
  )

  const infoContent = (
    <div className="space-y-1 pb-1">
      {/* Stats: a quiet row of figures */}
      <section aria-label={t('noteInspector.statistics')} className="px-2 pb-3">
        <dl className="grid grid-cols-3 gap-y-3 px-2 pt-2">
          {[
            { value: words, label: t('documentInfo.wordsLabel') },
            { value: chars, label: t('documentInfo.charactersLabel') },
            ...(equations > 0
              ? [{ value: equations, label: t('documentInfo.equationsLabel') }]
              : []),
            ...(images > 0 ? [{ value: images, label: t('documentInfo.imagesLabel') }] : []),
          ].map(({ value, label }) => (
            <div key={label} className="flex min-w-0 flex-col-reverse">
              <dt className="truncate text-[13px] text-muted-foreground">{label}</dt>
              <dd className="font-serif text-[26px] font-normal leading-tight tabular-nums text-foreground">
                {value.toLocaleString(language)}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="doc-info-meta" className="border-t border-border px-2 pb-3 pt-2">
        <h3
          id="doc-info-meta"
          className="flex h-8 items-center px-2 text-xs font-medium text-muted-foreground"
        >
          {t('documentInfo.tabInfo')}
        </h3>
        <dl>
          {notebook &&
            metaRow(
              t('documentInfo.notebookLabel'),
              <span className="block truncate">{notebook.name}</span>,
            )}
          {metaRow(t('documentInfo.typeLabel'), displayNoteType)}
          {note.sourceUrl &&
            metaRow(
              t('documentInfo.sourceWebLabel'),
              <a
                href={note.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block truncate text-foreground underline decoration-border underline-offset-2 hover:decoration-foreground"
                title={note.sourceUrl}
              >
                {note.sourceUrl.replace(/^https?:\/\//, '')}
              </a>,
            )}
          {createdAt &&
            metaRow(
              t('documentInfo.createdLabel'),
              <span title={formatDistanceToNow(createdAt, { addSuffix: true, locale })}>
                {formatAbsoluteDateLocalized(createdAt, language, 'd MMM yyyy', locale)}
              </span>,
            )}
          {updatedAt &&
            metaRow(
              t('documentInfo.modifiedLabel'),
              <span
                title={formatAbsoluteDateLocalized(
                  updatedAt,
                  language,
                  'd MMM yyyy · HH:mm',
                  locale,
                )}
              >
                {formatDistanceToNow(updatedAt, { addSuffix: true, locale })}
              </span>,
            )}
          {(note.labels ?? []).length > 0 &&
            metaRow(
              t('documentInfo.labelsSection'),
              <span className="flex flex-wrap gap-1">
                {(note.labels ?? []).map((label) => (
                  <span
                    key={label}
                    className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                  >
                    {label}
                  </span>
                ))}
              </span>,
            )}
        </dl>
      </section>

      <div className="border-t border-border px-4 pb-2 pt-3 empty:hidden">
        {!note._isShared && (
          <NoteEditorPropertiesPanel noteId={note.id} notebookId={note.notebookId} />
        )}
      </div>
    </div>
  )

  const versionsContent = (
    <section
      aria-labelledby="doc-info-versions"
      className={cn('px-2 pb-4', embedded && 'border-t border-border pt-2')}
    >
      <div className="flex h-8 items-center gap-1.5 px-2">
        <h3 id="doc-info-versions" className="text-xs font-medium text-muted-foreground">
          {t('documentInfo.tabVersions')}
        </h3>
        {historyEnabled && historyEntries.length > 0 && (
          <span className="font-mono text-xs tabular-nums text-faint-foreground">
            {historyEntries.length}
          </span>
        )}
      </div>
      {!historyEnabled ? (
        <div className="space-y-2 px-2 pt-0.5">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t('documentInfo.historyDisabled')}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await enableNoteHistory(note.id)
              setHistoryEnabled(true)
              setShowHistory(true)
              emitNoteChange({ type: 'updated', note: { ...note, historyEnabled: true } })
            }}
          >
            {t('documentInfo.enableHistory')}
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1 px-2">
            <Button
              size="sm"
              variant="outline"
              disabled={isSavingVersion}
              className={cn(versionSaved && 'text-success')}
              onClick={async () => {
                setIsSavingVersion(true)
                try {
                  await commitNoteHistory(note.id)
                  setVersionSaved(true)
                  loadHistory()
                  setTimeout(() => setVersionSaved(false), 3000)
                } catch (e) {
                  console.error(e)
                } finally {
                  setIsSavingVersion(false)
                }
              }}
            >
              {isSavingVersion ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  {t('documentInfo.savingEllipsis')}
                </>
              ) : versionSaved ? (
                <>
                  <Check className="size-3.5" /> {t('documentInfo.versionSaved')}
                </>
              ) : (
                t('documentInfo.saveThisVersion')
              )}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-muted-foreground"
              onClick={() => setShowHistory(true)}
              title={t('documentInfo.comparisonSubtitle')}
            >
              <HistoryIcon className="size-3.5" />
              {t('documentInfo.comparisonMode')}
            </Button>
          </div>

          {isLoadingHistory && historyEntries.length === 0 ? (
            <div className="flex items-center gap-2 px-2 py-1 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              {t('documentInfo.loading')}
            </div>
          ) : historyEntries.length === 0 ? (
            <p className="px-2 text-xs text-muted-foreground">{t('documentInfo.noVersion')}</p>
          ) : (
            <ul className="space-y-px">
              {historyEntries.map((entry, idx) => (
                <li
                  key={entry.id}
                  className="group flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors duration-150 hover:bg-accent focus-within:bg-accent motion-reduce:transition-none"
                >
                  <span className="font-mono text-xs tabular-nums text-foreground">
                    v{entry.version}
                  </span>
                  <span
                    className="min-w-0 flex-1 truncate text-xs text-muted-foreground"
                    title={formatDistanceToNow(new Date(entry.createdAt), {
                      addSuffix: true,
                      locale,
                    })}
                  >
                    {formatAbsoluteDateLocalized(
                      new Date(entry.createdAt),
                      language,
                      'd MMM · HH:mm',
                      locale,
                    )}
                    {idx === 0 && (
                      <span className="ms-1.5 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                        {t('documentInfo.latestBadge')}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => handleRestoreVersion(entry.id)}
                      disabled={!!isRestoring || !!isDeleting}
                      title={t('documentInfo.restoreTooltip')}
                      aria-label={t('documentInfo.restoreTooltip')}
                      className="text-muted-foreground"
                    >
                      {isRestoring === entry.id ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <RotateCcw />
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => handleDeleteVersion(entry.id)}
                      disabled={!!isRestoring || !!isDeleting}
                      title={t('documentInfo.deleteTooltip')}
                      aria-label={t('documentInfo.deleteTooltip')}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      {isDeleting === entry.id ? <Loader2 className="animate-spin" /> : <Trash2 />}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )

  return (
    <>
      {embedded ? (
        <div className="flex w-full flex-col">
          {infoContent}
          {/* Versions of a shared note belong to its owner. */}
          {!note._isShared && versionsContent}
        </div>
      ) : (
        <div className="flex w-full h-full flex-col bg-background overflow-hidden">
          <div className="flex h-12 shrink-0 items-center gap-2 px-3">
            <div role="tablist" className="flex flex-1 items-center rounded-lg bg-muted p-0.5">
              {(['info', 'versions', 'network'] as Tab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    'h-7 flex-1 truncate rounded-md px-2.5 text-[13px] transition-colors duration-150',
                    activeTab === tab
                      ? 'bg-background font-medium text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.06)]'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tab === 'info'
                    ? t('documentInfo.tabInfo')
                    : tab === 'versions'
                      ? t('documentInfo.tabVersions')
                      : t('documentInfo.tabNetwork')}
                </button>
              ))}
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label={t('general.close')}
              title={t('general.close')}
              className="text-muted-foreground"
            >
              <X />
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {activeTab === 'info' && infoContent}
            {activeTab === 'versions' && versionsContent}
            {activeTab === 'network' && <NoteNetworkTab noteId={note.id} />}
          </div>
        </div>
      )}

      {showHistory && (
        <NoteHistoryModal
          open={showHistory}
          onOpenChange={(v) => setShowHistory(v)}
          note={note}
          enabled={historyEnabled}
          onEnableHistory={async () => {
            await enableNoteHistory(note.id)
            setHistoryEnabled(true)
            emitNoteChange({ type: 'updated', note: { ...note, historyEnabled: true } })
          }}
          onRestored={(restored) => {
            setShowHistory(false)
            onNoteRestored?.(restored)
          }}
        />
      )}
    </>
  )
}
