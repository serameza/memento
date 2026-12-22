'use client'

import { Node, mergeAttributes } from '@tiptap/core'
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewContent } from '@tiptap/react'
import { ChevronRight, X, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'

const ToggleView = ({ node, updateAttributes, deleteNode, getPos, editor }: any) => {
  const [opened, setOpened] = useState(node.attrs.opened !== false)
  const { t } = useLanguage()

  const toggle = () => {
    const next = !opened
    setOpened(next)
    updateAttributes({ opened: next })
  }

  const unwrap = () => {
    const pos = getPos()
    if (typeof pos !== 'number') return
    const { state } = editor
    const toggleNode = state.doc.nodeAt(pos)
    if (!toggleNode) return
    const children: any[] = []
    toggleNode.forEach((child: any) => {
      children.push(child.toJSON())
    })
    if (children.length === 0) children.push({ type: 'paragraph' })
    editor
      .chain()
      .focus()
      .deleteRange({ from: pos, to: pos + toggleNode.nodeSize })
      .run()
    editor.chain().focus().insertContentAt(pos, children).run()
  }

  return (
    <NodeViewWrapper className="toggle-block group/toggle my-1" dir="auto">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={toggle}
          contentEditable={false}
          aria-expanded={opened}
          aria-label={opened ? t('richTextEditor.toggleOpened') : t('richTextEditor.toggleClosed')}
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <ChevronRight
            className={cn(
              'size-4 transition-transform duration-150 motion-reduce:transition-none rtl:-scale-x-100',
              opened && 'rotate-90 rtl:-rotate-90',
            )}
          />
        </button>
        <span
          className="flex-1 cursor-pointer select-none text-xs text-muted-foreground"
          onClick={toggle}
          contentEditable={false}
        >
          {opened ? t('richTextEditor.toggleOpened') : t('richTextEditor.toggleClosed')}
        </span>
        <div className="flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover/toggle:opacity-100 group-focus-within/toggle:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100">
          <button
            type="button"
            onClick={unwrap}
            contentEditable={false}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            title={t('richTextEditor.toggleUnwrap')}
            aria-label={t('richTextEditor.toggleUnwrap')}
          >
            <X className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={deleteNode}
            contentEditable={false}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
            title={t('richTextEditor.toggleDelete')}
            aria-label={t('richTextEditor.toggleDelete')}
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>

      <div className={cn('ms-3 border-s border-border ps-4', !opened && 'hidden')}>
        <NodeViewContent className="toggle-content" />
      </div>
    </NodeViewWrapper>
  )
}

export const ToggleExtension = Node.create({
  name: 'toggleBlock',

  group: 'block',

  content: 'block+',

  defining: true,

  addAttributes() {
    return {
      opened: {
        default: true,
        parseHTML: (element) => element.getAttribute('data-opened') !== 'false',
        renderHTML: (attributes) => ({
          'data-opened': attributes.opened,
        }),
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="toggle-block"]',
      },
      {
        tag: 'details',
        getAttrs: (element) => {
          if (typeof element === 'string') return false
          return { opened: !(element as HTMLElement).hasAttribute('closed') }
        },
      },
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'toggle-block',
        class: 'toggle-block',
      }),
      0,
    ]
  },

  addNodeView() {
    return ReactNodeViewRenderer(ToggleView)
  },
})

export function insertToggleBlock(editor: any) {
  editor
    .chain()
    .focus()
    .insertContent({
      type: 'toggleBlock',
      attrs: { opened: true },
      content: [{ type: 'paragraph' }],
    })
    .run()
}

/** Turns an existing block into a collapsible section holding the block's content. */
export function turnIntoToggleBlock(editor: any, blockPos: number, blockNode: any) {
  if (!blockNode || blockPos < 0) return

  const nodeJson = blockNode.toJSON()

  editor
    .chain()
    .focus()
    .deleteRange({
      from: blockPos,
      to: blockPos + blockNode.nodeSize,
    })
    .insertContentAt(blockPos, {
      type: 'toggleBlock',
      attrs: { opened: true },
      content: [nodeJson],
    })
    .setTextSelection(blockPos + 2)
    .run()
}
