'use client'

import { Node, mergeAttributes } from '@tiptap/core'
import { ReactNodeViewRenderer, NodeViewWrapper } from '@tiptap/react'
import { Trash2, X, Sparkles, Loader2 } from 'lucide-react'
import { useState, useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import katex from 'katex'

function renderKatex(latex: string, display: boolean): { html: string } {
  try {
    const html = katex.renderToString(latex, {
      displayMode: display,
      throwOnError: false,
      errorColor: 'var(--destructive)',
    })
    return { html }
  } catch {
    return { html: '' }
  }
}

const MATH_BUTTONS: Array<{ label: string; insert: string; title?: string; titleKey?: string }> = [
  { label: '½', insert: '\\frac{}{}', titleKey: 'mathEditor.fraction' },
  { label: '√', insert: '\\sqrt{}', titleKey: 'mathEditor.root' },
  { label: '∑', insert: '\\sum_{}^{}', titleKey: 'mathEditor.sum' },
  { label: '∫', insert: '\\int_{}^{}', titleKey: 'mathEditor.integral' },
  { label: 'x²', insert: '^{}', titleKey: 'mathEditor.power' },
  { label: 'x₂', insert: '_{}', titleKey: 'mathEditor.subscript' },
  { label: '×', insert: '\\times', titleKey: 'mathEditor.multiplication' },
  { label: '÷', insert: '\\div', titleKey: 'mathEditor.division' },
  { label: '±', insert: '\\pm', titleKey: 'mathEditor.plusMinus' },
  { label: '≤', insert: '\\leq', titleKey: 'mathEditor.lessOrEqual' },
  { label: '≥', insert: '\\geq', titleKey: 'mathEditor.greaterOrEqual' },
  { label: '≠', insert: '\\neq', titleKey: 'mathEditor.notEqual' },
  { label: '→', insert: '\\rightarrow', titleKey: 'mathEditor.rightArrow' },
  { label: '∞', insert: '\\infty', titleKey: 'mathEditor.infinity' },
  { label: 'α', insert: '\\alpha', title: 'Alpha' },
  { label: 'β', insert: '\\beta', title: 'Beta' },
  { label: 'γ', insert: '\\gamma', title: 'Gamma' },
  { label: 'π', insert: '\\pi', title: 'Pi' },
  { label: 'θ', insert: '\\theta', title: 'Theta' },
  { label: 'Δ', insert: '\\Delta', title: 'Delta' },
]

const MathEquationView = ({ node, updateAttributes, deleteNode, selected }: any) => {
  const { t } = useLanguage()
  const latex = node.attrs.latex || ''
  const [editing, setEditing] = useState(!latex)
  const [input, setInput] = useState(latex)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiInput, setAiInput] = useState('')
  const [showAi, setShowAi] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const renderRef = useRef<HTMLDivElement>(null)

  const { html } = renderKatex(latex, true)

  useEffect(() => {
    if (editing && inputRef.current) inputRef.current.focus()
  }, [editing])

  useEffect(() => {
    if (renderRef.current && html) renderRef.current.innerHTML = html
  }, [html])

  const commit = () => {
    updateAttributes({ latex: input })
    if (input.trim()) setEditing(false)
  }

  const insertSymbol = (symbol: string) => {
    const el = inputRef.current
    if (!el) {
      setInput((prev: string) => prev + symbol)
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const newVal = input.slice(0, start) + symbol + input.slice(end)
    setInput(newVal)
    setTimeout(() => {
      el.focus()
      const cursorPos = start + symbol.length
      if (symbol.includes('{}')) {
        const braceIdx = symbol.indexOf('{')
        el.setSelectionRange(start + braceIdx + 1, start + braceIdx + 1)
      } else {
        el.setSelectionRange(cursorPos, cursorPos)
      }
    }, 0)
  }

  const handleAiGenerate = async () => {
    if (!aiInput.trim()) return
    setAiLoading(true)
    try {
      const res = await fetch('/api/ai/math-from-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: aiInput }),
      })
      const data = await res.json()
      if (res.ok && data.latex) {
        setInput(data.latex)
        setShowAi(false)
        setAiInput('')
      }
    } catch (e) {
      console.error(e)
    } finally {
      setAiLoading(false)
    }
  }

  const livePreview = renderKatex(input, true).html

  return (
    <NodeViewWrapper className="math-block my-4" dir="auto" data-selected={selected}>
      {editing ? (
        <div className="space-y-2 rounded-lg border border-border bg-background p-2.5">
          {/* Toolbar */}
          <div className="flex flex-wrap gap-0.5 border-b border-border pb-2">
            {MATH_BUTTONS.map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={() => insertSymbol(btn.insert)}
                className="flex size-7 items-center justify-center rounded-md font-serif text-[13px] text-foreground transition-colors hover:bg-accent"
                title={btn.titleKey ? t(btn.titleKey) : btn.title}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {/* AI generation */}
          {showAi ? (
            <div className="flex items-center gap-1.5 rounded-md bg-ai-soft px-2 py-1.5">
              <Sparkles className="size-3.5 shrink-0 text-ai" />
              <input
                type="text"
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAiGenerate()
                  }
                }}
                placeholder={t('richTextEditor.mathAiPlaceholder')}
                className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint-foreground"
                autoFocus
              />
              {aiLoading ? (
                <Loader2 className="size-3.5 animate-spin text-ai" />
              ) : (
                <button
                  type="button"
                  onClick={handleAiGenerate}
                  disabled={!aiInput.trim()}
                  className="rounded-md px-1.5 py-0.5 text-xs font-medium text-ai transition-colors hover:bg-background/60 disabled:opacity-40"
                >
                  {t('richTextEditor.mathConfirm')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAi(false)}
                aria-label={t('richTextEditor.mathCancel')}
                className="rounded-md p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowAi(true)}
              className="flex h-6 items-center gap-1.5 rounded-md px-1.5 text-xs text-ai transition-colors hover:bg-ai-soft"
            >
              <Sparkles className="size-3.5" />
              {t('richTextEditor.mathAi')}
            </button>
          )}

          {/* LaTeX input */}
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                commit()
              }
              if (e.key === 'Escape' && latex) {
                setInput(latex)
                setEditing(false)
              }
            }}
            placeholder={t('richTextEditor.mathPlaceholder')}
            className="w-full resize-none rounded-md border border-border bg-background px-2.5 py-1.5 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
            rows={2}
          />

          {/* Live preview */}
          {input.trim() && (
            <div
              className="overflow-x-auto rounded-md bg-surface-subtle px-4 py-3 text-center"
              ref={(el) => {
                if (el) el.innerHTML = livePreview
              }}
            />
          )}

          {/* Actions */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-0.5">
              {latex && (
                <button
                  type="button"
                  onClick={() => {
                    setInput(latex)
                    setEditing(false)
                  }}
                  className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  title={t('richTextEditor.mathCancel')}
                  aria-label={t('richTextEditor.mathCancel')}
                >
                  <X className="size-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={deleteNode}
                className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
                title={t('richTextEditor.mathDelete')}
                aria-label={t('richTextEditor.mathDelete')}
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
            <button
              onClick={commit}
              disabled={!input.trim()}
              className="h-7 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-40"
            >
              {t('richTextEditor.mathConfirm')}
            </button>
          </div>
        </div>
      ) : (
        <div
          className={cn(
            'group/math relative overflow-hidden rounded-lg transition-colors duration-150 hover:bg-surface-subtle motion-reduce:transition-none',
            selected && 'ring-2 ring-ring',
          )}
        >
          <div ref={renderRef} className="overflow-x-auto px-6 py-3 text-center" />
          <div className="absolute top-1.5 end-1.5 flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover/math:opacity-100 group-focus-within/math:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="flex h-6 items-center rounded-md px-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {t('richTextEditor.mathEdit')}
            </button>
            <button
              type="button"
              onClick={deleteNode}
              aria-label={t('richTextEditor.mathDelete')}
              title={t('richTextEditor.mathDelete')}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </div>
      )}
    </NodeViewWrapper>
  )
}

// Inline math node — renders $x^2$ inline within text
const InlineMathView = ({ node }: any) => {
  const ref = useRef<HTMLSpanElement>(null)
  const latex = node.attrs.latex || ''

  useEffect(() => {
    if (ref.current) {
      const { html } = renderKatex(latex, false)
      ref.current.innerHTML = html
    }
  }, [latex])

  return <NodeViewWrapper as="span" ref={ref} className="inline-math" />
}

export const MathEquationExtension = Node.create({
  name: 'mathEquationBlock',
  group: 'block',
  atom: true,
  defining: true,

  addAttributes() {
    return {
      latex: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-latex') || el.textContent || '',
        renderHTML: (attrs) => ({ 'data-latex': attrs.latex }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="math-equation"]' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'math-equation',
        'data-latex': node.attrs.latex,
        class: 'math-equation-block',
      }),
      node.attrs.latex || '',
    ]
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathEquationView)
  },

  addInputRules() {
    return [
      {
        find: /\$\$([^$]+)\$\$$/,
        handler: ({ state, range, match }: any) => {
          const latex = match[1]
          const tr = state.tr
          tr.deleteRange(range.from, range.to)
          tr.insert(range.from, state.schema.nodes.mathEquationBlock.create({ latex }))
        },
      },
    ] as any
  },
})

// Inline math mark — detects $...$ in text
export const InlineMathExtension = Node.create({
  name: 'inlineMath',
  group: 'inline',
  inline: true,
  atom: true,

  addAttributes() {
    return {
      latex: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-latex') || el.textContent || '',
        renderHTML: (attrs) => ({ 'data-latex': attrs.latex }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-type="inline-math"]' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'inline-math',
        'data-latex': node.attrs.latex,
        class: 'inline-math',
      }),
      node.attrs.latex || '',
    ]
  },

  addNodeView() {
    return ReactNodeViewRenderer(InlineMathView)
  },

  addInputRules() {
    return [
      {
        find: /(?:^|\s)\$([^$\n]+)\$$/,
        handler: ({ state, range, match }: any) => {
          const fullMatch = match[0]
          const latex = match[1]
          const leadingSpace = fullMatch.startsWith(' ') ? ' ' : ''

          const tr = state.tr
          tr.deleteRange(range.from, range.to)
          tr.insert(range.from, [
            ...(leadingSpace ? [state.schema.text(' ')] : []),
            state.schema.nodes.inlineMath.create({ latex }),
          ])
        },
      },
    ] as any
  },
})

export function insertMathEquation(editor: any) {
  editor
    .chain()
    .focus()
    .insertContent({
      type: 'mathEquationBlock',
      attrs: { latex: '' },
    })
    .run()
}
