'use client'

import { Node, mergeAttributes } from '@tiptap/core'
import { ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import type { Editor } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { StructuredViewBlockEmbed } from '@/components/structured-view-block-embed'

function StructuredViewBlockView(props: NodeViewProps) {
  return (
    <NodeViewWrapper
      className="structured-view-block-wrapper"
      data-drag-handle
      contentEditable={false}
    >
      <StructuredViewBlockEmbed
        notebookId={props.node.attrs.notebookId}
        displayMode={props.node.attrs.displayMode}
        isLocal={props.node.attrs.isLocal}
        localColumnsJson={props.node.attrs.localColumnsJson}
        localRowsJson={props.node.attrs.localRowsJson}
        updateAttributes={props.updateAttributes}
        editor={props.editor}
      />
    </NodeViewWrapper>
  )
}

/** Starter content of a new local database, in the user's language when `t` is given. */
function buildDefaultTable(t?: (key: string) => string) {
  const label = (key: string, fallback: string) => (t ? t(key) : fallback)
  const todo = label('structuredViews.filterTodo', 'To do')
  const columns = [
    { id: 'col-title', name: label('agents.form.name', 'Name'), type: 'text' },
    { id: 'col-done', name: label('structuredViews.filterDone', 'Done'), type: 'checkbox' },
    {
      id: 'col-status',
      name: label('structuredViews.propertyStatus', 'Status'),
      type: 'select',
      options: [
        todo,
        label('structuredViewBlock.statusInProgress', 'In progress'),
        label('notes.completedLabel', 'Completed'),
      ],
    },
  ]
  const rows = ['row-1', 'row-2'].map((id) => ({
    id,
    values: { 'col-title': '', 'col-done': false, 'col-status': todo },
  }))
  return { localColumnsJson: JSON.stringify(columns), localRowsJson: JSON.stringify(rows) }
}

const defaultTable = buildDefaultTable()

export const StructuredViewBlockExtension = Node.create({
  name: 'structuredViewBlock',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      notebookId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-sv-notebook-id'),
        renderHTML: (attrs) =>
          attrs.notebookId ? { 'data-sv-notebook-id': attrs.notebookId } : {},
      },
      displayMode: {
        default: 'table',
        parseHTML: (el) => el.getAttribute('data-sv-mode') || 'table',
        renderHTML: (attrs) => ({ 'data-sv-mode': attrs.displayMode || 'table' }),
      },
      filterJson: {
        default: '{}',
        parseHTML: (el) => el.getAttribute('data-sv-filter') || '{}',
        renderHTML: (attrs) => ({ 'data-sv-filter': attrs.filterJson || '{}' }),
      },
      isLocal: {
        default: true, // a new block is a self-contained local database
        parseHTML: (el) => el.getAttribute('data-sv-is-local') === 'true',
        renderHTML: (attrs) =>
          attrs.isLocal ? { 'data-sv-is-local': 'true' } : { 'data-sv-is-local': 'false' },
      },
      localColumnsJson: {
        default: defaultTable.localColumnsJson,
        parseHTML: (el) => el.getAttribute('data-sv-local-cols') || '[]',
        renderHTML: (attrs) => ({ 'data-sv-local-cols': attrs.localColumnsJson || '[]' }),
      },
      localRowsJson: {
        default: defaultTable.localRowsJson,
        parseHTML: (el) => el.getAttribute('data-sv-local-rows') || '[]',
        renderHTML: (attrs) => ({ 'data-sv-local-rows': attrs.localRowsJson || '[]' }),
      },
    }
  },

  parseHTML() {
    return [
      { tag: 'div[data-structured-view-block]' },
      {
        tag: 'div[data-database-block]',
        getAttrs: () => ({
          isLocal: true,
          ...defaultTable,
        }),
      },
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-structured-view-block': 'true' })]
  },

  addNodeView() {
    return ReactNodeViewRenderer(StructuredViewBlockView)
  },
})

export function insertStructuredViewBlockAtSelection(
  editor: Editor,
  t?: (key: string) => string,
): boolean {
  const type = editor.schema.nodes.structuredViewBlock
  if (!type) return false

  const attrs = {
    notebookId: null,
    displayMode: 'table',
    filterJson: '{}',
    isLocal: true,
    ...buildDefaultTable(t),
  }
  const { empty, $from } = editor.state.selection
  const parent = $from.parent

  if (empty && parent.type.name === 'paragraph' && parent.content.size === 0) {
    const pos = $from.before()
    return editor
      .chain()
      .focus()
      .command(({ tr, dispatch }) => {
        tr.replaceWith(pos, pos + parent.nodeSize, type.create(attrs))
        if (dispatch) dispatch(tr)
        return true
      })
      .run()
  }

  return editor.chain().focus().insertContent({ type: 'structuredViewBlock', attrs }).run()
}

export function replaceBlockWithStructuredView(
  editor: Editor,
  blockPos: number,
  blockNode: PMNode,
  t?: (key: string) => string,
): void {
  const type = editor.schema.nodes.structuredViewBlock
  if (!type || blockPos < 0 || !blockNode) return
  const attrs = {
    notebookId: null,
    displayMode: 'table',
    filterJson: '{}',
    isLocal: true,
    ...buildDefaultTable(t),
  }
  const svNode = type.create(attrs)
  editor.view.dispatch(editor.state.tr.replaceWith(blockPos, blockPos + blockNode.nodeSize, svNode))
  editor.commands.focus()
}
