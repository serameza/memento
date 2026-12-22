'use client'

import { useState, useEffect } from 'react'
import { Node, mergeAttributes } from '@tiptap/core'
import { ReactNodeViewRenderer, NodeViewWrapper } from '@tiptap/react'
import { List, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import type { Editor } from '@tiptap/core'

interface HeadingEntry {
  id: string
  level: number
  text: string
  pos: number
}

function collectHeadings(editor: Editor): HeadingEntry[] {
  const headings: HeadingEntry[] = []
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'heading') {
      const level = node.attrs.level as number
      if (level >= 1 && level <= 3) {
        const text = node.textContent.trim()
        if (text) {
          headings.push({
            id: node.attrs['data-id'] || `heading-${pos}`,
            level,
            text,
            pos,
          })
        }
      }
    }
  })
  return headings
}

const OutlineView = ({ editor, deleteNode }: any) => {
  const { t } = useLanguage()
  const [headings, setHeadings] = useState<HeadingEntry[]>(() => collectHeadings(editor as Editor))

  // Re-collect headings when the editor content changes
  useEffect(() => {
    const update = () => setHeadings(collectHeadings(editor as Editor))
    editor.on('update', update)
    return () => {
      editor.off('update', update)
    }
  }, [editor])

  const scrollToHeading = (pos: number) => {
    const docSize = editor.state.doc.content.size
    const safePos = Math.min(pos + 1, docSize)
    editor.chain().focus().setTextSelection(safePos).scrollIntoView().run()
  }

  return (
    <NodeViewWrapper
      className="outline-block group/outline my-4"
      contentEditable={false}
      dir="auto"
    >
      <div className="flex h-7 items-center justify-between">
        <div className="flex items-center gap-1.5">
          <List className="size-3.5 text-muted-foreground" />
          <span className="text-xs font-medium text-muted-foreground">
            {t('richTextEditor.outlineTitle')}
          </span>
        </div>
        <button
          type="button"
          onClick={deleteNode}
          className="flex size-6 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity duration-150 hover:bg-accent hover:text-destructive focus-visible:opacity-100 group-hover/outline:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100"
          title={t('richTextEditor.outlineDelete')}
          aria-label={t('richTextEditor.outlineDelete')}
        >
          <X className="size-3.5" />
        </button>
      </div>
      <div className="overflow-hidden border-s border-border ps-2">
        {headings.length === 0 ? (
          <p className="px-2 py-1 text-[13px] text-muted-foreground">
            {t('richTextEditor.outlineEmpty')}
          </p>
        ) : (
          <nav>
            {headings.map((h, i) => {
              const indent = (h.level - 1) * 16
              return (
                <button
                  type="button"
                  key={`${h.id}-${i}`}
                  style={{ paddingInlineStart: `${indent + 8}px` }}
                  className="flex w-full min-w-0 items-center rounded-md py-1 pe-2 text-start transition-colors hover:bg-accent"
                  onClick={() => scrollToHeading(h.pos)}
                >
                  <span
                    className={cn(
                      'min-w-0 flex-1 break-words text-[13px] leading-snug',
                      h.level === 1 && 'font-medium text-foreground',
                      h.level === 2 && 'text-foreground/90',
                      h.level >= 3 && 'text-muted-foreground',
                    )}
                  >
                    {h.text}
                  </span>
                </button>
              )
            })}
          </nav>
        )}
      </div>
    </NodeViewWrapper>
  )
}

export const OutlineExtension = Node.create({
  name: 'outlineBlock',

  group: 'block',

  atom: true,

  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-type="outline-block"]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'outline-block',
        class: 'outline-block',
      }),
    ]
  },

  addNodeView() {
    return ReactNodeViewRenderer(OutlineView)
  },
})

export function insertOutlineBlock(editor: any) {
  editor
    .chain()
    .focus()
    .insertContent({
      type: 'outlineBlock',
    })
    .run()
}
