import { Extension } from '@tiptap/core'
import { Plugin, PluginKey, NodeSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

/** Adds the 'block-selected' class to the top-level blocks covered by the current selection. */
export const BlockSelectionExtension = Extension.create({
  name: 'blockSelection',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('blockSelection'),
        props: {
          decorations(state) {
            const { from, to, empty } = state.selection
            if (empty) return DecorationSet.empty

            const decorations: Decoration[] = []

            // Top-level nodes only (direct children of the doc)
            state.doc.forEach((node, offset) => {
              const start = offset
              const end = offset + node.nodeSize

              const intersects = Math.max(start, from) < Math.min(end, to)
              if (intersects) {
                // Decoration.node only applies to block nodes
                if (node.isBlock) {
                  try {
                    decorations.push(
                      Decoration.node(start, end, {
                        class: 'block-selected',
                      }),
                    )
                  } catch (e) {
                    // some node structures reject a node decoration
                  }
                }
              }
            })

            const isNodeSel = state.selection instanceof NodeSelection

            // Highlight only a multi-block or explicit node selection.
            if (decorations.length > 1 || (decorations.length === 1 && isNodeSel)) {
              return DecorationSet.create(state.doc, decorations)
            }

            return DecorationSet.empty
          },
        },
      }),
    ]
  },
})
