'use client'

import { Node, mergeAttributes } from '@tiptap/core'
import { ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import { useEffect, useRef, useState, useCallback } from 'react'
import { Zap, AlertCircle, Unlink, ArrowRight, Trash2 } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { NOTE_REQUEST_SAVE_EVENT } from '@/lib/note-change-sync'
import { openNotePeek } from '@/lib/note-peek-sync'

declare module '@tiptap/core' {
  interface Storage {
    liveBlock: {
      hostNoteId: string | null
    }
  }
}

// ---------------------------------------------------------------------------
// LiveBlock Node View
// ---------------------------------------------------------------------------

function LiveBlockView({ node, updateAttributes, deleteNode, editor, getPos }: NodeViewProps) {
  const { t } = useLanguage()
  const { sourceNoteId, blockId, snapshotContent, sourceNoteTitle } = node.attrs
  const [localContent, setLocalContent] = useState(snapshotContent || '')
  const [isDeleted, setIsDeleted] = useState(false)
  const [isOffline, setIsOffline] = useState(false)
  const [pulse, setPulse] = useState(false)
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const requestSave = useCallback(() => {
    const hostNoteId = editor.storage.liveBlock?.hostNoteId
    if (hostNoteId) {
      window.dispatchEvent(
        new CustomEvent(NOTE_REQUEST_SAVE_EVENT, {
          detail: { noteId: hostNoteId, reason: 'live-block-mutation' },
        }),
      )
    }
  }, [editor])

  // Fetch current block status on mount
  useEffect(() => {
    if (!sourceNoteId || !blockId) return
    fetch(`/api/blocks/${encodeURIComponent(blockId)}/status?sourceNoteId=${sourceNoteId}`)
      .then((r) => r.json())
      .then((data: { exists: boolean; content: string; sourceNoteTitle: string }) => {
        if (!data.exists) {
          if (snapshotContent?.trim()) {
            setLocalContent(snapshotContent)
            return
          }
          setIsDeleted(true)
        } else {
          setLocalContent(data.content)
          updateAttributes({ snapshotContent: data.content, sourceNoteTitle: data.sourceNoteTitle })
        }
      })
      .catch(() => setIsOffline(true))
  }, [sourceNoteId, blockId, snapshotContent, updateAttributes])

  // Listen for real-time block update events
  useEffect(() => {
    const handleBlockUpdate = (e: CustomEvent) => {
      if (e.detail?.blockId !== blockId) return
      setLocalContent(e.detail.content)
      updateAttributes({ snapshotContent: e.detail.content })
      setPulse(true)
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current)
      pulseTimerRef.current = setTimeout(() => setPulse(false), 1200)
    }
    const handleBlockDeleted = (e: CustomEvent) => {
      if (e.detail?.blockId !== blockId) return
      setIsDeleted(true)
    }

    window.addEventListener('live-block:update', handleBlockUpdate as EventListener)
    window.addEventListener('live-block:deleted', handleBlockDeleted as EventListener)
    return () => {
      window.removeEventListener('live-block:update', handleBlockUpdate as EventListener)
      window.removeEventListener('live-block:deleted', handleBlockDeleted as EventListener)
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current)
    }
  }, [blockId, updateAttributes])

  /** Turns the live block into a local paragraph (keeps the displayed text). */
  const handleDetach = useCallback(() => {
    const pos = getPos()
    if (typeof pos !== 'number') return
    const currentNode = editor.state.doc.nodeAt(pos)
    if (!currentNode) return

    const text = localContent.trim()
    const paragraph = editor.state.schema.nodes.paragraph.create(
      null,
      text ? editor.state.schema.text(text) : undefined,
    )
    editor.view.dispatch(editor.state.tr.replaceWith(pos, pos + currentNode.nodeSize, paragraph))
    editor.commands.focus()
    requestSave()
  }, [editor, getPos, localContent, requestSave])

  const handleRemove = useCallback(() => {
    deleteNode()
    requestSave()
  }, [deleteNode, requestSave])

  const handleOpenSource = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault()
      event.stopPropagation()
      openNotePeek({ noteId: sourceNoteId, blockId: blockId || undefined })
    },
    [sourceNoteId, blockId],
  )

  // Calm by default: a 2 px start rule says "this passage lives elsewhere"; state tokens only for problems.
  const ruleClass = isDeleted
    ? 'border-s-destructive'
    : isOffline
      ? 'border-s-warning'
      : pulse
        ? 'border-s-primary bg-accent/60'
        : 'border-s-primary/60'

  const headerTitle = isDeleted
    ? t('liveBlock.sourceDisconnected')
    : sourceNoteTitle || t('liveBlock.connectedNote')

  const actionButtonClass =
    'flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'

  return (
    <NodeViewWrapper>
      <div className="group/liveblock not-prose my-4">
        <div
          className={`w-full border-s-2 ps-4 transition-colors duration-150 motion-reduce:transition-none ${ruleClass}`}
        >
          {/* Header */}
          <div className="flex h-7 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              {isDeleted ? (
                <AlertCircle className="size-3.5 shrink-0 text-destructive" />
              ) : (
                <Zap
                  className={`size-3.5 shrink-0 ${isOffline ? 'text-warning' : 'text-muted-foreground'}`}
                />
              )}
              <span className="max-w-[240px] cursor-default truncate text-xs font-medium text-muted-foreground">
                {headerTitle}
              </span>
              {isDeleted ? (
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs text-destructive">
                  {t('liveBlock.statusDisconnected')}
                </span>
              ) : isOffline ? (
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs text-warning">
                  {t('liveBlock.statusOffline')}
                </span>
              ) : (
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                  {t('liveBlock.statusLive')}
                </span>
              )}
            </div>
            <div
              className={`flex shrink-0 items-center gap-0.5 ${isDeleted ? '' : 'opacity-0 group-hover/liveblock:opacity-100 group-focus-within/liveblock:opacity-100 [@media(hover:none)]:opacity-100'} transition-opacity duration-150 motion-reduce:transition-none`}
            >
              <button
                type="button"
                onClick={handleDetach}
                title={t('liveBlock.detachHelp')}
                className={`${actionButtonClass} ${isDeleted ? 'text-destructive hover:text-destructive' : ''}`}
                contentEditable={false}
              >
                <Unlink className="size-3.5" />
                {t('liveBlock.detachLink')}
              </button>
              {!isDeleted && (
                <button
                  type="button"
                  onClick={handleOpenSource}
                  className={actionButtonClass}
                  contentEditable={false}
                >
                  {t('liveBlock.openSource')} <ArrowRight className="size-3.5 rtl:-scale-x-100" />
                </button>
              )}
              <button
                type="button"
                onClick={handleRemove}
                title={t('liveBlock.removeBlock')}
                aria-label={t('liveBlock.removeBlock')}
                className={`${actionButtonClass} hover:text-destructive`}
                contentEditable={false}
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          </div>
          {/* Content */}
          <div className="pb-1">
            <p
              className="whitespace-pre-wrap text-[0.95em] leading-relaxed text-foreground/90"
              contentEditable={false}
            >
              {localContent || t('liveBlock.emptyContent')}
            </p>
          </div>
        </div>
      </div>
    </NodeViewWrapper>
  )
}

// ---------------------------------------------------------------------------
// TipTap Node Definition
// ---------------------------------------------------------------------------

export const LiveBlockExtension = Node.create({
  name: 'liveBlock',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addStorage() {
    return {
      hostNoteId: null as string | null,
    }
  },

  addAttributes() {
    return {
      sourceNoteId: { default: '' },
      blockId: { default: '' },
      snapshotContent: { default: '' },
      sourceNoteTitle: { default: '' },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-live-block]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-live-block': 'true' })]
  },

  addNodeView() {
    return ReactNodeViewRenderer(LiveBlockView)
  },
})
