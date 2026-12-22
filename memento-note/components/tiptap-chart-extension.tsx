'use client'

import { Node } from '@tiptap/core'
import { ReactNodeViewRenderer, NodeViewWrapper, NodeViewContent } from '@tiptap/react'
import { NoteChartFromCode } from './note-chart'
import { useState } from 'react'
import { Code, BarChart3, AlertCircle } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'

/**
 * ChartExtension - TipTap Node extension for rendering chart blocks
 *
 * Detects <pre><code class="language-chart"> blocks and renders them
 * as visual charts using the NoteChartFromCode component.
 */
export const ChartExtension = Node.create({
  name: 'chartBlock',

  group: 'block',

  code: true,

  defining: true,

  addOptions() {
    return {
      HTMLAttributes: {},
    }
  },

  addAttributes() {
    return {
      code: {
        default: '',
        parseHTML: (element) => {
          if (element instanceof HTMLElement) {
            const codeEl = element.querySelector('code')
            return codeEl?.textContent || ''
          }
          return ''
        },
        renderHTML: () => ({}),
      },
      language: {
        default: 'chart',
        parseHTML: (element) => {
          if (element instanceof HTMLElement) {
            const codeEl = element.querySelector('code')
            // Check for class="language-chart" or data-language="chart"
            if (codeEl?.classList.contains('language-chart')) return 'chart'
            return element.getAttribute('data-language') || 'chart'
          }
          return 'chart'
        },
        renderHTML: (attributes) => ({
          'data-language': attributes.language,
        }),
      },
    }
  },

  parseHTML() {
    return [
      {
        tag: 'pre',
        // Ahead of the code block, which also reads <pre>: a saved chart reopens as a chart.
        priority: 60,
        getAttrs: (node) => {
          if (typeof node === 'string') return false
          const element = node as HTMLElement
          const codeEl = element.querySelector('code')

          // Detect chart blocks by class="language-chart"
          if (codeEl && codeEl.classList.contains('language-chart')) {
            // Store the code content as an attribute
            const codeContent = codeEl.textContent || ''
            return {
              code: codeContent,
              language: 'chart',
            }
          }

          return false
        },
      },
    ]
  },

  renderHTML({ HTMLAttributes, node }) {
    // Get the code content from node attrs
    const code = node.attrs.code || ''
    return [
      'pre',
      { ...HTMLAttributes, class: 'language-chart' },
      ['code', { class: 'language-chart' }, code],
    ]
  },

  addNodeView() {
    return ReactNodeViewRenderer(ChartBlockView, {
      contentEditable: false,
    } as any)
  },
})

/**
 * ChartBlockView - React component for rendering chart blocks in TipTap
 *
 * Features:
 * - Visual chart rendering with NoteChartFromCode
 * - Toggle between visual and code view
 * - Edit mode for modifying chart data
 * - Error handling for invalid chart data
 */
function ChartBlockView(props: any) {
  const { t } = useLanguage()
  const [isEditing, setIsEditing] = useState(false)

  const code = props.node?.attrs?.code || ''

  // Check if chart code is valid when not editing
  const isValidChart = !isEditing && code.trim().length > 0

  if (isEditing) {
    return (
      <NodeViewWrapper className="notion-chart-code-block my-6 overflow-hidden rounded-lg border border-border">
        <div className="flex h-8 items-center gap-1.5 border-b border-border px-2.5">
          <Code className="size-3.5 text-muted-foreground" />
          <span className="text-xs font-medium text-muted-foreground">{t('chart.code')}</span>
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            className="ms-auto flex h-6 items-center rounded-md px-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            {t('noteInspector.blocks.done')}
          </button>
        </div>
        <NodeViewContent
          as={'pre' as any}
          className="overflow-x-auto bg-surface-subtle p-3 font-mono text-xs"
        />
      </NodeViewWrapper>
    )
  }

  return (
    <NodeViewWrapper className="notion-chart-block group/chart relative my-6">
      <div className="relative">
        {/* Chart visual rendering */}
        {isValidChart ? (
          <NoteChartFromCode code={code} />
        ) : (
          <div className="flex items-start gap-2.5 rounded-lg border border-dashed border-border bg-surface-subtle px-3 py-2.5">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div>
              <p className="text-[13px] font-medium text-foreground">{t('chart.invalid')}</p>
              <p className="text-xs text-muted-foreground">{t('chart.invalidDescription')}</p>
            </div>
          </div>
        )}

        {/* Block actions — revealed on hover / focus */}
        <div className="absolute top-1.5 end-1.5 flex items-center gap-0.5 rounded-md border border-border bg-popover p-0.5 opacity-0 transition-opacity duration-150 group-hover/chart:opacity-100 group-focus-within/chart:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100">
          {isValidChart && (
            <span className="flex h-6 items-center gap-1 px-1.5 text-xs text-muted-foreground">
              <BarChart3 className="size-3.5" />
              {t('noteInspector.blocks.chart')}
            </span>
          )}
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            title={t('chart.editSource')}
            aria-label={t('chart.editSource')}
          >
            <Code className="size-3.5" />
          </button>
        </div>
      </div>
    </NodeViewWrapper>
  )
}
