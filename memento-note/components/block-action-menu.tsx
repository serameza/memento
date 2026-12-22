'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useLanguage } from '@/lib/i18n'
import type { Editor } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { copyTextToClipboard } from '@/lib/editor/copy-text-to-clipboard'
import { ensureBlockReferenceId } from '@/lib/editor/block-reference-id'
import { rememberBlockReference } from '@/lib/editor/parse-block-reference'
import { toast } from 'sonner'
import { useAiConsent } from '@/components/legal/ai-consent-provider'
import { aiErrorMessage } from '@/lib/ai/ai-error-message'
import {
  Trash2,
  Copy,
  Repeat,
  Link,
  ChevronRight,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  CodeXml,
  Database,
  ArrowUp,
  ArrowDown,
  AlignLeft,
  ClipboardCopy,
  Sparkles,
  ChevronsRightLeft,
  MessageSquareWarning,
  ListTree,
  Columns3,
} from 'lucide-react'
import { replaceBlockWithStructuredView } from '@/components/tiptap-structured-view-block-extension'
import { turnIntoToggleBlock } from '@/components/tiptap-toggle-extension'
import { turnIntoCalloutBlock } from '@/components/tiptap-callout-extension'
import { insertOutlineBlock } from '@/components/tiptap-outline-extension'
import { insertColumnsBlock } from '@/components/tiptap-columns-extension'

interface BlockActionMenuProps {
  editor: Editor
  onClose: () => void
  anchorRect: DOMRect
  blockPos: number
  blockNode: PMNode | null
  noteId?: string
  sourceNoteTitle?: string
  onBlockReferenceCopied?: (html: string) => void
}

type TurnIntoType =
  | 'paragraph'
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'bulletList'
  | 'orderedList'
  | 'taskList'
  | 'blockquote'
  | 'codeBlock'
  | 'database'

interface TurnIntoOption {
  id: TurnIntoType
  icon: typeof Heading1
  command?: (editor: Editor) => void
  isDatabase?: boolean
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Puts the cursor in the block before applying a transformation */
function focusBlock(editor: Editor, blockPos: number) {
  const docSize = editor.state.doc.content.size
  const cursorPos = Math.min(blockPos + 1, docSize)
  editor.chain().focus().setTextSelection(cursorPos).run()
}

/**
 * Applies a transformation by going through a paragraph first: a direct toggle fails
 * for heading to list, blockquote or code block.
 */
function makeTurnCommand(cmd: (e: Editor) => void): (e: Editor) => void {
  return (editor: Editor) => {
    // clearNodes turns it back into a paragraph without losing text
    editor.chain().focus().clearNodes().run()
    cmd(editor)
  }
}

const TURN_INTO_OPTIONS: TurnIntoOption[] = [
  { id: 'paragraph', icon: AlignLeft, command: (e) => e.chain().focus().clearNodes().run() },
  {
    id: 'heading1',
    icon: Heading1,
    command: (e) => e.chain().focus().clearNodes().toggleHeading({ level: 1 }).run(),
  },
  {
    id: 'heading2',
    icon: Heading2,
    command: (e) => e.chain().focus().clearNodes().toggleHeading({ level: 2 }).run(),
  },
  {
    id: 'heading3',
    icon: Heading3,
    command: (e) => e.chain().focus().clearNodes().toggleHeading({ level: 3 }).run(),
  },
  {
    id: 'bulletList',
    icon: List,
    command: makeTurnCommand((e) => e.chain().focus().toggleBulletList().run()),
  },
  {
    id: 'orderedList',
    icon: ListOrdered,
    command: makeTurnCommand((e) => e.chain().focus().toggleOrderedList().run()),
  },
  {
    id: 'taskList',
    icon: CheckSquare,
    command: makeTurnCommand((e) => e.chain().focus().toggleTaskList().run()),
  },
  {
    id: 'blockquote',
    icon: Quote,
    command: makeTurnCommand((e) => e.chain().focus().toggleBlockquote().run()),
  },
  {
    id: 'codeBlock',
    icon: CodeXml,
    command: makeTurnCommand((e) => e.chain().focus().toggleCodeBlock().run()),
  },
  { id: 'database', icon: Database, isDatabase: true },
]

function getBlockPlainContent(editor: Editor, blockPos: number, blockNode: PMNode | null): string {
  const node = blockNode ?? (blockPos >= 0 ? editor.state.doc.nodeAt(blockPos) : null)
  if (!node || blockPos < 0) return ''
  const from = blockPos + 1
  const to = blockPos + node.nodeSize - 1
  if (to > from) {
    return editor.state.doc.textBetween(from, to, '\n', '').trim()
  }
  return node.textContent?.trim() ?? ''
}

/** Moves a block up (swaps it with the previous sibling) */
function moveBlockUp(editor: Editor, blockPos: number, blockNode: PMNode): boolean {
  const { doc } = editor.state
  let prevPos = -1
  let prevNode: PMNode | null = null
  doc.forEach((node, offset) => {
    if (offset + node.nodeSize === blockPos) {
      prevPos = offset
      prevNode = node
    }
  })
  if (prevPos < 0 || !prevNode) return false
  const safePrev = prevNode as PMNode
  const tr = editor.state.tr
  const from = prevPos
  const to = blockPos + blockNode.nodeSize
  tr.replaceWith(from, to, [blockNode.copy(blockNode.content), safePrev.copy(safePrev.content)])
  editor.view.dispatch(tr)
  // Put the cursor back in the moved block (now at prevPos)
  const docSize = editor.state.doc.content.size
  editor
    .chain()
    .focus()
    .setTextSelection(Math.min(prevPos + 1, docSize))
    .run()
  return true
}

/** Moves a block down (swaps it with the next sibling) */
function moveBlockDown(editor: Editor, blockPos: number, blockNode: PMNode): boolean {
  const { doc } = editor.state
  const nextPos = blockPos + blockNode.nodeSize
  const nextNode = doc.nodeAt(nextPos)
  if (!nextNode) return false
  const tr = editor.state.tr
  const from = blockPos
  const to = nextPos + nextNode.nodeSize
  tr.replaceWith(from, to, [nextNode.copy(nextNode.content), blockNode.copy(blockNode.content)])
  editor.view.dispatch(tr)
  const newPos = blockPos + nextNode.nodeSize
  const docSize = editor.state.doc.content.size
  editor
    .chain()
    .focus()
    .setTextSelection(Math.min(newPos + 1, docSize))
    .run()
  return true
}

export function BlockActionMenu({
  editor,
  onClose,
  anchorRect,
  blockPos,
  blockNode,
  noteId,
  sourceNoteTitle,
  onBlockReferenceCopied,
}: BlockActionMenuProps) {
  const { t } = useLanguage()
  const { requestAiConsent } = useAiConsent()
  const menuRef = useRef<HTMLDivElement>(null)
  const [showTurnInto, setShowTurnInto] = useState(false)
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleDelete = useCallback(() => {
    if (blockNode && blockPos >= 0) {
      editor
        .chain()
        .focus()
        .deleteRange({ from: blockPos, to: blockPos + blockNode.nodeSize })
        .run()
    }
    onClose()
  }, [editor, blockNode, blockPos, onClose])

  const handleDuplicate = useCallback(() => {
    if (blockNode && blockPos >= 0) {
      const insertPos = blockPos + blockNode.nodeSize
      editor.view.dispatch(editor.state.tr.insert(insertPos, blockNode.copy()))
      editor.commands.focus()
    }
    onClose()
  }, [editor, blockNode, blockPos, onClose])

  const handleMoveUp = useCallback(() => {
    if (blockNode && blockPos >= 0) {
      const ok = moveBlockUp(editor, blockPos, blockNode)
      if (!ok) toast(t('blockAction.moveUpFirst'))
    }
    onClose()
  }, [editor, blockNode, blockPos, onClose, t])

  const handleMoveDown = useCallback(() => {
    if (blockNode && blockPos >= 0) {
      const ok = moveBlockDown(editor, blockPos, blockNode)
      if (!ok) toast(t('blockAction.moveDownLast'))
    }
    onClose()
  }, [editor, blockNode, blockPos, onClose, t])

  const handleCopyContent = useCallback(async () => {
    const text = getBlockPlainContent(editor, blockPos, blockNode)
    if (!text) {
      toast(t('blockAction.emptyBlock'))
      onClose()
      return
    }
    const ok = await copyTextToClipboard(text)
    if (ok) toast.success(t('blockAction.contentCopied'))
    else toast.error(t('blockAction.copyRefFailed'))
    onClose()
  }, [editor, blockPos, blockNode, onClose, t])

  const handleCopyRef = useCallback(async () => {
    if (!noteId?.trim()) {
      toast.error(t('blockAction.copyRefNoNote'))
      onClose()
      return
    }
    const blockId = ensureBlockReferenceId(editor, blockPos, blockNode)
    if (!blockId) {
      toast.error(t('blockAction.copyRefUnsupported'))
      onClose()
      return
    }
    const html = editor.getHTML()
    const blockContent = getBlockPlainContent(editor, blockPos, blockNode)
    onBlockReferenceCopied?.(html)
    const ref = `${window.location.origin}/home?openNote=${encodeURIComponent(noteId)}#block-${encodeURIComponent(blockId)}`
    const copied = await copyTextToClipboard(ref)
    if (copied) {
      rememberBlockReference(ref, { blockContent, sourceNoteTitle })
      toast.success(t('blockAction.copied'))
    } else {
      toast.error(t('blockAction.copyRefFailed'))
    }
    onClose()
  }, [blockNode, blockPos, editor, noteId, onBlockReferenceCopied, onClose, sourceNoteTitle, t])

  const handleCreateDiagram = useCallback(async () => {
    const text = getBlockPlainContent(editor, blockPos, blockNode)
    if (!text || text.trim().split(/\s+/).length < 3) {
      toast.error(t('blockAction.createDiagramEmpty'))
      onClose()
      return
    }

    // GDPR: the block text is sent to an AI provider — consent first (the server checks again).
    const consented = await requestAiConsent()
    onClose()
    if (!consented) return

    const toastId = toast.loading(t('blockAction.createDiagramLoading'))

    const { generateDiagramFromText } = await import('@/app/actions/diagram')
    let canvasId: string
    try {
      const res = await generateDiagramFromText(text, noteId)
      if (!res.success || !res.canvasId) {
        toast.error(aiErrorMessage(res, t, { fallbackKey: 'blockAction.createDiagramFailed' }), {
          id: toastId,
        })
        return
      }
      canvasId = res.canvasId
    } catch (err) {
      console.error('[handleCreateDiagram] Generation error:', err)
      toast.error(t('blockAction.createDiagramFailed'), { id: toastId })
      return
    }

    // The canvas exists from here on: if the image step fails, still point the user to it.
    const labUrl = `/lab?id=${encodeURIComponent(canvasId)}`
    try {
      const canvasRes = await fetch(`/api/canvas?id=${encodeURIComponent(canvasId)}`)
      const canvasData = await canvasRes.json()
      if (!canvasRes.ok || !canvasData.canvas?.data) throw new Error('canvas load failed')

      const { exportExcalidrawSceneToPngBlob } =
        await import('@/lib/client/excalidraw-export-image')
      const blob = await exportExcalidrawSceneToPngBlob(canvasData.canvas.data)
      if (!blob) throw new Error('png export failed')

      const fd = new FormData()
      fd.append('file', blob, `diagram-${canvasId.slice(-8)}.png`)
      const up = await fetch('/api/upload', { method: 'POST', body: fd })
      const upJson = await up.json()
      if (!up.ok || !upJson.url) throw new Error('upload failed')

      const imageUrl = upJson.url

      const insertPos = blockPos + (blockNode ? blockNode.nodeSize : 0)
      const htmlToInsert =
        `<p><a href="${labUrl}" target="_blank"><img src="${imageUrl}" alt="${escapeHtmlAttr(t('blockAction.createDiagramImageAlt'))}" style="max-width: 100%; border-radius: 8px; border: 1px solid rgba(0,0,0,0.1);" /></a></p><p>🎨 <a href="${labUrl}" target="_blank"><strong>${escapeHtmlAttr(t('blockAction.createDiagramEditLink'))}</strong></a></p>`.trim()

      editor.chain().focus().insertContentAt(insertPos, htmlToInsert).run()

      toast.success(t('blockAction.createDiagramSuccess'), { id: toastId })
    } catch (err) {
      console.error('[handleCreateDiagram] Insert error:', err)
      toast.error(t('blockAction.createDiagramInsertFailed'), {
        id: toastId,
        action: {
          label: t('blockAction.createDiagramOpenLab'),
          onClick: () => window.open(labUrl, '_blank'),
        },
      })
    }
  }, [editor, blockPos, blockNode, noteId, onClose, t, requestAiConsent])

  const handleTurnInto = useCallback(
    (option: TurnIntoOption) => {
      if (blockPos >= 0 && blockNode) {
        if (option.isDatabase) {
          replaceBlockWithStructuredView(editor, blockPos, blockNode, t)
        } else if (option.command) {
          focusBlock(editor, blockPos)
          option.command(editor)
        }
      }
      setShowTurnInto(false)
      onClose()
    },
    [editor, blockNode, blockPos, onClose, t],
  )

  const handleTurnIntoEnter = useCallback(() => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    setShowTurnInto(true)
  }, [])

  const handleTurnIntoLeave = useCallback(() => {
    hoverTimerRef.current = setTimeout(() => setShowTurnInto(false), 200)
  }, [])

  const handleSubmenuEnter = useCallback(() => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
  }, [])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    }
  }, [onClose])

  const menuLeft = anchorRect.right + 6
  const menuTop = anchorRect.top - 4

  const menuStyle: React.CSSProperties = {
    position: 'fixed',
    left: menuLeft > window.innerWidth - 230 ? anchorRect.left - 215 : menuLeft,
    top: Math.max(10, Math.min(menuTop, window.innerHeight - 620)),
    zIndex: 9999,
    maxHeight: window.innerHeight - 20,
    overflowY: 'auto',
  }

  return createPortal(
    <div ref={menuRef} style={menuStyle} className="block-action-menu">
      {/* Move */}
      <button type="button" className="block-action-item" onClick={handleMoveUp}>
        <ArrowUp size={16} />
        <span>{t('blockAction.moveUp')}</span>
      </button>
      <button type="button" className="block-action-item" onClick={handleMoveDown}>
        <ArrowDown size={16} />
        <span>{t('blockAction.moveDown')}</span>
      </button>

      <div className="block-action-separator" />

      {/* Turn into */}
      <div className="block-action-submenu-wrap" onMouseLeave={handleTurnIntoLeave}>
        <button
          type="button"
          className="block-action-item block-action-submenu-trigger"
          onClick={() => setShowTurnInto((v) => !v)}
          onMouseEnter={handleTurnIntoEnter}
        >
          <Repeat size={16} />
          <span>{t('blockAction.turnInto')}</span>
          <ChevronRight size={14} className="ml-auto" />
        </button>

        {showTurnInto && (
          <div className="block-action-submenu" onMouseEnter={handleSubmenuEnter}>
            {TURN_INTO_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="block-action-item"
                onClick={() => handleTurnInto(opt)}
              >
                <opt.icon size={16} />
                <span>{t(`blockAction.turnInto_${opt.id}`)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="block-action-separator" />

      {/* Collapsible section */}
      <button
        type="button"
        className="block-action-item"
        onClick={() => {
          turnIntoToggleBlock(editor, blockPos, blockNode)
          onClose()
        }}
      >
        <ChevronsRightLeft size={16} />
        <span>{t('richTextEditor.blockActionInsertToggle')}</span>
      </button>

      {/* Callout */}
      <button
        type="button"
        className="block-action-item"
        onClick={() => {
          turnIntoCalloutBlock(editor, blockPos, blockNode, 'info')
          onClose()
        }}
      >
        <MessageSquareWarning size={16} />
        <span>{t('richTextEditor.blockActionInsertCallout')}</span>
      </button>

      {/* Outline */}
      <button
        type="button"
        className="block-action-item"
        onClick={() => {
          insertOutlineBlock(editor)
          onClose()
        }}
      >
        <ListTree size={16} />
        <span>{t('richTextEditor.slashOutline')}</span>
      </button>

      {/* Columns */}
      <button
        type="button"
        className="block-action-item"
        onClick={() => {
          insertColumnsBlock(editor, 2)
          onClose()
        }}
      >
        <Columns3 size={16} />
        <span>{t('richTextEditor.slashColumns')}</span>
      </button>

      <div className="block-action-separator" />

      {/* Diagram */}
      <button
        type="button"
        className="block-action-item"
        onClick={() => {
          void handleCreateDiagram()
        }}
      >
        <Sparkles size={16} className="text-warning transition-all duration-200" />
        <span className="font-medium text-warning flex flex-col items-start gap-0.5">
          <span>{t('blockAction.createDiagram')}</span>
        </span>
      </button>

      <div className="block-action-separator" />

      {/* Copy */}
      <button
        type="button"
        className="block-action-item"
        onClick={() => {
          void handleCopyContent()
        }}
      >
        <ClipboardCopy size={16} />
        <span>{t('blockAction.copyContent')}</span>
      </button>
      <button
        type="button"
        className="block-action-item"
        onClick={() => {
          void handleCopyRef()
        }}
      >
        <Link size={16} />
        <span>{t('blockAction.copyRef')}</span>
      </button>

      <div className="block-action-separator" />

      {/* Destructive actions */}
      <button type="button" className="block-action-item" onClick={handleDuplicate}>
        <Copy size={16} />
        <span>{t('blockAction.duplicate')}</span>
      </button>
      <button
        type="button"
        className="block-action-item block-action-item--danger"
        onClick={handleDelete}
      >
        <Trash2 size={16} />
        <span>{t('blockAction.delete')}</span>
      </button>
    </div>,
    document.body,
  )
}
