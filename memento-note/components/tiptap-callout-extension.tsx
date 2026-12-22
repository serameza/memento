'use client'

import { Node, mergeAttributes } from '@tiptap/core'
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewContent } from '@tiptap/react'
import { Info, AlertTriangle, Lightbulb, CheckCircle, XCircle, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'

type CalloutType = 'info' | 'warning' | 'tip' | 'success' | 'danger'

// Callouts share one calm surface, no rule; only the icon carries the type (state tokens).
const CALLOUT_STYLES: Record<
  CalloutType,
  { bg: string; border: string; icon: string; iconColor: string }
> = {
  info: {
    bg: 'bg-surface-subtle',
    border: 'border-transparent',
    icon: 'text-muted-foreground',
    iconColor: 'text-muted-foreground',
  },
  warning: {
    bg: 'bg-surface-subtle',
    border: 'border-transparent',
    icon: 'text-warning',
    iconColor: 'text-warning',
  },
  tip: {
    bg: 'bg-surface-subtle',
    border: 'border-transparent',
    icon: 'text-primary',
    iconColor: 'text-primary',
  },
  success: {
    bg: 'bg-surface-subtle',
    border: 'border-transparent',
    icon: 'text-success',
    iconColor: 'text-success',
  },
  danger: {
    bg: 'bg-surface-subtle',
    border: 'border-transparent',
    icon: 'text-destructive',
    iconColor: 'text-destructive',
  },
}

const CALLOUT_ICONS: Record<CalloutType, typeof Info> = {
  info: Info,
  warning: AlertTriangle,
  tip: Lightbulb,
  success: CheckCircle,
  danger: XCircle,
}

const CALLOUT_TYPES: CalloutType[] = ['info', 'warning', 'tip', 'success', 'danger']

function CalloutTypePicker({
  current,
  onChange,
}: {
  current: CalloutType
  onChange: (t: CalloutType) => void
}) {
  const [open, setOpen] = useState(false)
  const CurrentIcon = CALLOUT_ICONS[current]

  return (
    <div className="relative" contentEditable={false}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(
          'flex size-6 items-center justify-center rounded-md transition-colors hover:bg-accent',
          CALLOUT_STYLES[current].iconColor,
        )}
      >
        <CurrentIcon className="size-4" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute top-full start-0 z-20 mt-1 flex gap-0.5 rounded-lg border border-border bg-popover p-1 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.16)]">
            {CALLOUT_TYPES.map((t) => {
              const Icon = CALLOUT_ICONS[t]
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={t === current}
                  onClick={() => {
                    onChange(t)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex size-7 items-center justify-center rounded-md transition-colors hover:bg-accent',
                    CALLOUT_STYLES[t].iconColor,
                    t === current && 'bg-accent',
                  )}
                >
                  <Icon className="size-4" />
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

const CalloutView = ({ node, updateAttributes, deleteNode, getPos, editor }: any) => {
  const type = (node.attrs.type || 'info') as CalloutType
  const styles = CALLOUT_STYLES[type]
  const { t } = useLanguage()

  const unwrap = () => {
    const pos = getPos()
    if (typeof pos !== 'number') return
    const toggleNode = editor.state.doc.nodeAt(pos)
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
    <NodeViewWrapper className="callout-block group/callout my-3" dir="auto">
      <div
        className={cn(
          'flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5',
          styles.bg,
          styles.border,
        )}
      >
        <div className="flex flex-col items-center gap-1 pt-[0.2em]">
          <CalloutTypePicker
            current={type}
            onChange={(newType) => updateAttributes({ type: newType })}
          />
        </div>
        <div className="callout-body min-w-0 flex-1">
          <NodeViewContent className="callout-content" />
        </div>
        <div className="flex shrink-0 items-center gap-0.5 pt-[0.2em] opacity-0 transition-opacity duration-150 group-hover/callout:opacity-100 group-focus-within/callout:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100">
          <button
            type="button"
            onClick={unwrap}
            contentEditable={false}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            title={t('richTextEditor.calloutUnwrap')}
            aria-label={t('richTextEditor.calloutUnwrap')}
          >
            <X className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={deleteNode}
            contentEditable={false}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
            title={t('richTextEditor.calloutDelete')}
            aria-label={t('richTextEditor.calloutDelete')}
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>
    </NodeViewWrapper>
  )
}

export const CalloutExtension = Node.create({
  name: 'calloutBlock',

  group: 'block',

  content: 'block+',

  defining: true,

  isolating: true,

  addAttributes() {
    return {
      type: {
        default: 'info',
        parseHTML: (element) => {
          const t = element.getAttribute('data-callout-type')
          return t && CALLOUT_TYPES.includes(t as CalloutType) ? t : 'info'
        },
        renderHTML: (attributes) => ({
          'data-callout-type': attributes.type,
        }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="callout-block"]' }, { tag: 'div[data-callout-type]' }]
  },

  renderHTML({ HTMLAttributes }) {
    const type = (HTMLAttributes['data-callout-type'] as CalloutType) || 'info'
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'callout-block',
        'data-callout-type': type,
        class: `callout-block callout-${type}`,
      }),
      0,
    ]
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutView)
  },
})

export function insertCalloutBlock(editor: any, type: CalloutType = 'info') {
  editor
    .chain()
    .focus()
    .insertContent({
      type: 'calloutBlock',
      attrs: { type },
      content: [{ type: 'paragraph' }],
    })
    .run()
}

export function turnIntoCalloutBlock(
  editor: any,
  blockPos: number,
  blockNode: any,
  type: CalloutType = 'info',
) {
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
      type: 'calloutBlock',
      attrs: { type },
      content: [nodeJson],
    })
    .setTextSelection(blockPos + 2)
    .run()
}
