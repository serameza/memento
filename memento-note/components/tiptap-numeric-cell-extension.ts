import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as PMNode } from '@tiptap/pm/model'

/**
 * Marks table cells that hold a plain figure ("3 k€", "12,5 %", "1 200", "−4")
 * with the `is-numeric` class, so the editor sets them in the mono face.
 * Display only: a decoration, nothing is written into the note.
 */
const NUMERIC_CELL = /^[\s\p{Sc}%‰+\-−–.,:/'’  \d٠-٩۰-۹]*(?:[kKmM]|Md|Mds|bn)?[\s\p{Sc}%‰]*$/u
const HAS_DIGIT = /[\d٠-٩۰-۹]/

function isNumericCellText(text: string): boolean {
  const value = text.trim()
  return value.length > 0 && value.length <= 24 && HAS_DIGIT.test(value) && NUMERIC_CELL.test(value)
}

function buildDecorations(doc: PMNode): DecorationSet {
  const decorations: Decoration[] = []
  doc.descendants((node, pos) => {
    if (node.type.name === 'table') {
      node.descendants((cell, offset) => {
        if (cell.type.name !== 'tableCell') return cell.type.name === 'tableRow'
        if (isNumericCellText(cell.textContent)) {
          decorations.push(
            Decoration.node(pos + 1 + offset, pos + 1 + offset + cell.nodeSize, {
              class: 'is-numeric',
            }),
          )
        }
        return false
      })
      return false
    }
    return node.isBlock
  })
  return DecorationSet.create(doc, decorations)
}

const key = new PluginKey<DecorationSet>('numericTableCells')

export const NumericTableCellExtension = Extension.create({
  name: 'numericTableCells',
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: (_, state) => buildDecorations(state.doc),
          apply: (tr, previous) => (tr.docChanged ? buildDecorations(tr.doc) : previous),
        },
        props: {
          decorations: (state) => key.getState(state),
        },
      }),
    ]
  },
})
