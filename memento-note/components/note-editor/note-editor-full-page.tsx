'use client'

import { useNoteEditorContext } from './note-editor-context'
import { NoteEditorToolbar } from './note-editor-toolbar'
import { useEditorWidth } from '@/hooks/use-editor-width'
import { cn } from '@/lib/utils'
import { NoteTitleBlock } from './note-title-block'
import { NoteContentArea } from './note-content-area'
import { NoteCoverHero, uniqueCoverCandidates } from './note-cover-hero'
import { ComparisonModal } from '@/components/comparison-modal'
import { FusionModal } from '@/components/fusion-modal'
import { ReminderDialog } from '@/components/reminder-dialog'
import { ContextualAIChat, type AiPanelRequest } from '@/components/contextual-ai-chat'
import { NoteDocumentInfoPanel } from '@/components/note-document-info-panel'
import { dateTextDirection, formatNoteCalendarDate } from '@/lib/utils/format-localized-date'
import { ImageIcon, Sparkles, Tag, X } from 'lucide-react'
import { toast } from 'sonner'
import { Note } from '@/lib/types'
import { GhostTags } from '@/components/ghost-tags'
import { LabelManager } from '@/components/label-manager'
import { NoteAttachments } from '@/components/note-attachments'
import { DocumentQAOverlay } from '@/components/document-qa-overlay'
import { useLanguage } from '@/lib/i18n'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { useEffect, useRef, useState } from 'react'
import { WikilinksBacklinksPanel } from '@/components/wikilinks-backlinks-panel'
import { MemoryEchoSection } from '@/components/memory-echo-section'
import { MemoryEchoPill, useEchoPlacement } from './memory-echo-pill'
import { useEchoConnections } from '@/lib/ai/echo-connections-client'
import { NoteInspector, InspectorDeepenSection } from './note-inspector'

interface NoteEditorFullPageProps {
  onClose: () => void
}

export function NoteEditorFullPage({ onClose }: NoteEditorFullPageProps) {
  const { t, language } = useLanguage()
  const { hasSuggestions } = useAiConsent()
  const dateDir = dateTextDirection(language)
  const { state, actions, note, readOnly, notebooks, fileInputRef, globalLabels } =
    useNoteEditorContext()
  // Asked again after each save: Memory Echo follows the note while it is being written.
  // No request while the AI consent is missing (the server would answer 403).
  const echoConnections = useEchoConnections(
    note.id,
    !readOnly && hasSuggestions,
    state.lastSavedAt?.getTime() ?? null,
  )

  // The editor (slash menu "/", mobile action sheet) asks for the AI panel through a window event.
  const [aiRequest, setAiRequest] = useState<AiPanelRequest | null>(null)
  const setAiOpen = actions.setAiOpen
  useEffect(() => {
    const onOpenAi = (e: Event) => {
      const detail = ((e as CustomEvent).detail ?? {}) as Omit<AiPanelRequest, 'nonce'>
      setAiOpen(true)
      setAiRequest({ ...detail, nonce: Date.now() })
    }
    window.addEventListener('memento-open-ai', onOpenAi)
    return () => window.removeEventListener('memento-open-ai', onOpenAi)
  }, [setAiOpen])
  // The note's own AI panel replaces the global assistant bubble while a note is open.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('note-editor-presence', { detail: true }))
    return () => {
      window.dispatchEvent(new CustomEvent('note-editor-presence', { detail: false }))
    }
  }, [])
  const [editorWidth] = useEditorWidth()
  const [docQAAttachment, setDocQAAttachment] = useState<{ id: string; fileName: string } | null>(
    null,
  )
  const [attachmentsCount, setAttachmentsCount] = useState(0)
  const [uploadTrigger, setUploadTrigger] = useState(0)
  const [comparisonSimilarity, setComparisonSimilarity] = useState<number | undefined>()
  const scrollRootRef = useRef<HTMLDivElement>(null)
  const articleRef = useRef<HTMLElement>(null)
  const { placement: measuredPlacement, articleShift } = useEchoPlacement(scrollRootRef, articleRef)
  // The text stays centred: it moves aside only for a note that opens with connections to show.
  // One found later, while writing, goes to the corner so the text never jumps.
  const [marginNoteId, setMarginNoteId] = useState<string | null>(null)
  const hasEchoConnections = (echoConnections?.length ?? 0) > 0
  const savedThisSession = state.lastSavedAt !== null
  useEffect(() => {
    if (hasEchoConnections && !savedThisSession) setMarginNoteId(note.id)
  }, [hasEchoConnections, savedThisSession, note.id])
  const echoPlacement =
    measuredPlacement === 'margin' && marginNoteId !== note.id ? 'corner' : measuredPlacement
  // Memory Echo is on screen whatever the inspector shows, except when it already lists the
  // related notes ("Connexions" tab): never hidden for good by a panel left open.
  // Labels and attached files of a shared note belong to its owner.
  const ownsNote = !note._isShared
  const showEcho = !readOnly && !(state.inspectorOpen && state.inspectorTab === 'connections')
  const [scrolled, setScrolled] = useState(false)
  const [coverPickerOpen, setCoverPickerOpen] = useState(false)
  useEffect(() => {
    setCoverPickerOpen(false)
  }, [note.id])

  // Always open a note at the top (title visible) — never inherit previous scroll
  useEffect(() => {
    const el = scrollRootRef.current
    if (!el) return
    el.scrollTop = 0
    setScrolled(false)
  }, [note.id])

  const fetchNotesByIds = async (noteIds: string[]) => {
    const notes = await Promise.all(
      noteIds.map(async (id) => {
        try {
          const res = await fetch(`/api/notes/${id}`)
          if (!res.ok) return null
          const data = await res.json()
          return data.success && data.data ? (data.data as Partial<Note>) : null
        } catch {
          return null
        }
      }),
    )
    return notes.filter((n): n is Partial<Note> => n !== null)
  }

  const getLabelType = (name: string): 'ai' | 'user' => {
    const found = globalLabels.find((l) => l.name.toLowerCase() === name.toLowerCase())
    return (found as any)?.type === 'ai' ? 'ai' : 'user'
  }

  // No cover by default: "Add a cover" picks one of the note's own images.
  const canAddCover =
    !readOnly && !state.coverImage && uniqueCoverCandidates(state.allImages).length > 0
  const hasCoverBand = Boolean(state.coverImage) || (coverPickerOpen && canAddCover)

  const handleNoteRestored = (r: Note) => {
    actions.setContent(r.content || '')
    actions.setTitle(r.title || '')
    actions.setIsDirty(false)
  }
  const labelsRow = state.labels.length > 0 || state.filteredSuggestions.length > 0

  return (
    <>
      <div className="flex h-full min-h-0 w-full flex-1 items-stretch overflow-hidden">
        {/* ── Reading column ── */}
        <div
          ref={scrollRootRef}
          onScroll={(e) => {
            const next = e.currentTarget.scrollTop > 4
            if (next !== scrolled) setScrolled(next)
          }}
          className="flex min-w-0 flex-1 flex-col overflow-y-auto bg-background max-md:scroll-pb-24 max-md:pb-16"
        >
          <NoteEditorToolbar
            mode="fullPage"
            onClose={onClose}
            onToggleAttachments={ownsNote ? () => setUploadTrigger((v) => v + 1) : undefined}
            attachmentsCount={attachmentsCount}
            scrolled={scrolled}
            onAddCover={canAddCover ? () => setCoverPickerOpen(true) : undefined}
          />

          {/* Cover band: only an explicit cover, never a generated one imposed on every note */}
          {hasCoverBand && (
            <div className="px-3 pt-1 sm:px-6">
              <NoteCoverHero
                coverUrl={state.coverImage}
                candidates={state.allImages}
                readOnly={readOnly}
                title={state.title}
                onSetCover={actions.setCoverImage}
                onClearCover={actions.clearCoverImage}
                pickerOpen={coverPickerOpen}
                onPickerOpenChange={setCoverPickerOpen}
              />
            </div>
          )}

          <div className="w-full px-5 sm:px-8">
            <article
              ref={articleRef}
              className={cn(
                'relative mx-auto w-full min-w-0 pb-40 md:pb-32',
                hasCoverBand ? 'pt-8 sm:pt-9' : 'pt-4 sm:pt-6',
                editorWidth === 'wide' ? 'max-w-[960px]' : 'max-w-[656px]',
              )}
              // Room for Memory Echo in the margin: text and card centred together.
              style={
                showEcho && echoPlacement === 'margin' && articleShift !== null
                  ? { marginInlineStart: articleShift, marginInlineEnd: 'auto' }
                  : undefined
              }
            >
              {/* Memory Echo in the margin, beside the paragraph being written. */}
              {showEcho && echoPlacement === 'margin' && (
                <MemoryEchoPill
                  key={note.id}
                  placement="margin"
                  connections={echoConnections}
                  onSeeAll={() => actions.openInspector('connections')}
                  articleRef={articleRef}
                  scrollRootRef={scrollRootRef}
                />
              )}
              <div className="group/cover-add">
                {!hasCoverBand && (
                  <div className="flex h-8 items-center">
                    {canAddCover && (
                      <button
                        type="button"
                        onClick={() => setCoverPickerOpen(true)}
                        className="-ms-2 inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground opacity-0 transition-[opacity,background-color,color] duration-150 hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/cover-add:opacity-100 motion-reduce:transition-none"
                      >
                        <ImageIcon className="size-3.5" aria-hidden />
                        {t('noteInspector.addCover')}
                      </button>
                    )}
                  </div>
                )}
                <NoteTitleBlock />
              </div>

              {/* Meta: date, labels (quiet pills), suggested labels */}
              <div className="mt-3.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-muted-foreground">
                <time
                  suppressHydrationWarning
                  dateTime={
                    note.contentUpdatedAt
                      ? new Date(note.contentUpdatedAt as unknown as string).toISOString()
                      : undefined
                  }
                  dir={dateDir}
                  lang={language === 'fa' ? 'fa' : language === 'ar' ? 'ar' : undefined}
                  className="font-mono text-xs tabular-nums"
                >
                  {formatNoteCalendarDate(note.contentUpdatedAt, language)}
                </time>
                {labelsRow && (
                  <span aria-hidden className="text-faint-foreground">
                    ·
                  </span>
                )}
                {state.labels.map((label) => {
                  const isAi = getLabelType(label) === 'ai'
                  return (
                    <span
                      key={label}
                      className="group/label inline-flex h-6 items-center gap-1 rounded-md bg-muted px-2 text-xs text-muted-foreground"
                    >
                      {isAi && (
                        <Sparkles
                          className="size-3 text-ai"
                          aria-label={t('noteInspector.aiLabel')}
                        />
                      )}
                      <span className="max-w-[16rem] truncate" dir="auto">
                        {label}
                      </span>
                      {!readOnly && ownsNote && (
                        <button
                          type="button"
                          onClick={() => actions.handleRemoveLabel(label)}
                          aria-label={t('noteInspector.removeLabel', { label })}
                          title={t('noteInspector.removeLabel', { label })}
                          className="-me-1 sr-only items-center justify-center rounded-sm text-faint-foreground hover:text-foreground focus-visible:not-sr-only focus-visible:inline-flex focus-visible:size-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover/label:not-sr-only group-hover/label:inline-flex group-hover/label:size-4 [@media(hover:none)]:not-sr-only [@media(hover:none)]:inline-flex [@media(hover:none)]:size-4"
                        >
                          <X className="size-3" />
                        </button>
                      )}
                    </span>
                  )
                })}
                {!readOnly && ownsNote && (
                  <GhostTags
                    className="mt-0 min-h-0"
                    suggestions={state.filteredSuggestions}
                    addedTags={state.labels}
                    isAnalyzing={state.isAnalyzingSuggestions}
                    onSelectTag={actions.handleSelectGhostTag}
                    onDismissTag={actions.handleDismissGhostTag}
                  />
                )}
                {!readOnly && ownsNote && (
                  <LabelManager
                    existingLabels={state.labels}
                    onUpdate={actions.setLabels}
                    trigger={
                      <button
                        type="button"
                        aria-label={t('labels.manageLabels')}
                        title={t('labels.manageLabels')}
                        className="inline-flex h-6 items-center rounded-md px-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Tag className="size-3.5" aria-hidden />
                      </button>
                    }
                  />
                )}
              </div>

              <div className="mt-8 w-full space-y-8">
                <NoteContentArea />

                {ownsNote && (
                  <NoteAttachments
                    noteId={note.id}
                    onOpenDocQA={(att) => setDocQAAttachment(att)}
                    onCountChange={setAttachmentsCount}
                    triggerUpload={uploadTrigger}
                  />
                )}

                {/* Memory Echo on a phone: pill above the bottom toolbar. */}
                {showEcho && echoPlacement === 'floating' && (
                  <MemoryEchoPill
                    key={note.id}
                    placement="floating"
                    connections={echoConnections}
                    onSeeAll={() => actions.openInspector('connections')}
                  />
                )}
              </div>
            </article>
          </div>

          {/* Memory Echo on a computer without room in the margin (inspector open, narrow
              window): pill in the bottom corner of the reading column, the card opens above. */}
          {showEcho && echoPlacement === 'corner' && (
            <div className="pointer-events-none sticky bottom-0 z-30 mt-auto h-0 w-full">
              <MemoryEchoPill
                key={note.id}
                placement="corner"
                connections={echoConnections}
                onSeeAll={() => actions.openInspector('connections')}
              />
            </div>
          )}
        </div>

        {/* ── "Second Brain" inspector ── */}
        <NoteInspector
          open={state.inspectorOpen}
          tab={state.inspectorTab}
          onTabChange={actions.openInspector}
          onClose={() => actions.setInspectorOpen(false)}
          connections={
            <div className="flex flex-col gap-6 px-[18px] pb-7 pt-[18px]">
              {!readOnly ? (
                <MemoryEchoSection
                  noteId={note.id}
                  showRemember
                  afterRelated={<InspectorDeepenSection />}
                  onCompareNotes={async (noteIds, meta) => {
                    setComparisonSimilarity(meta?.similarity)
                    actions.setComparisonNotes(await fetchNotesByIds(noteIds))
                  }}
                  onMergeNotes={async (noteIds) => {
                    actions.setFusionNotes(await fetchNotesByIds(noteIds))
                  }}
                />
              ) : (
                <InspectorDeepenSection />
              )}
              <WikilinksBacklinksPanel noteId={note.id} showEmpty />
            </div>
          }
          ai={
            <ContextualAIChat
              embedded
              onClose={() => actions.setAiOpen(false)}
              request={aiRequest}
              onBeforeGenerate={async () => {
                if (state.isDirty) await actions.handleSaveInPlace({ silent: true })
              }}
              noteTitle={state.title}
              noteContent={state.content}
              noteImages={state.allImages}
              noteId={note.id}
              onApplyToNote={
                readOnly
                  ? undefined
                  : (nc: string, options?: { asRichText?: boolean }) => {
                      actions.setPreviousContentForCopilot(state.content)
                      if (options?.asRichText) {
                        // Markdown → rich text: one atomic switch out of markdown
                        actions.convertToRichText(nc)
                      } else {
                        actions.setContent(nc)
                        if (state.isMarkdown) actions.setShowMarkdownPreview(true)
                      }
                    }
              }
              onUndoLastAction={
                state.previousContentForCopilot !== null
                  ? () => {
                      actions.setContent(state.previousContentForCopilot!)
                      actions.setPreviousContentForCopilot(null)
                    }
                  : undefined
              }
              lastActionApplied={state.previousContentForCopilot !== null}
              notebooks={notebooks}
              diagramInsertFormat={state.isMarkdown ? 'markdown' : 'html'}
            />
          }
          details={
            <NoteDocumentInfoPanel
              embedded
              note={note}
              content={state.content}
              onNoteRestored={handleNoteRestored}
            />
          }
        />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={actions.handleImageUpload}
      />

      {docQAAttachment && (
        <DocumentQAOverlay
          attachment={docQAAttachment}
          noteId={note.id}
          noteContent={state.content}
          onClose={() => setDocQAAttachment(null)}
          onApplyToNote={(content) => {
            actions.setPreviousContentForCopilot(state.content)
            actions.setContent(state.content + '\n\n' + content)
          }}
        />
      )}

      <ReminderDialog
        open={state.showReminderDialog}
        onOpenChange={actions.setShowReminderDialog}
        currentReminder={state.currentReminder}
        onSave={actions.handleReminderSave}
        onRemove={actions.handleRemoveReminder}
      />

      {state.comparisonNotes.length > 0 && (
        <ComparisonModal
          isOpen
          onClose={() => {
            setComparisonSimilarity(undefined)
            actions.setComparisonNotes([])
          }}
          notes={state.comparisonNotes}
          similarity={comparisonSimilarity}
          onMergeNotes={async (noteIds) => {
            actions.setFusionNotes(await fetchNotesByIds(noteIds))
          }}
        />
      )}

      {state.fusionNotes.length > 0 && (
        <FusionModal
          isOpen
          onClose={() => actions.setFusionNotes([])}
          notes={state.fusionNotes}
          onConfirmFusion={async ({ title, content }, options) => {
            await actions.handleSaveInPlace()
            const { createNote, updateNote } = await import('@/app/actions/notes')
            await createNote({
              title,
              content,
              labels: options.keepAllTags
                ? [...new Set(state.fusionNotes.flatMap((n) => n.labels || []))]
                : state.fusionNotes[0].labels || [],
              color: state.fusionNotes[0].color,
              type: 'text',
              isMarkdown: true,
              autoGenerated: true,
              aiProvider: 'fusion',
              notebookId: state.fusionNotes[0].notebookId ?? undefined,
            })
            if (options.archiveOriginals) {
              for (const fusionNote of state.fusionNotes) {
                if (fusionNote.id) {
                  await updateNote(fusionNote.id, { isArchived: true })
                }
              }
            }
            toast.success(t('toast.notesFusionSuccess'))
            actions.setFusionNotes([])
          }}
        />
      )}
    </>
  )
}
