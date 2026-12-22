import { Extension } from '@tiptap/core'

/**
 * Turns the block under the cursor into Heading 1, 2, 3 or a paragraph, cycling with a shortcut.
 * Cmd+Shift+H stays on highlight (the Highlight default).
 */
export const TurnIntoShortcutExtension = Extension.create({
  name: 'turnIntoShortcut',

  addKeyboardShortcuts() {
    return {
      'Mod-Alt-h': () => {
        const { editor } = this

        if (editor.isActive('heading', { level: 1 })) {
          return editor.chain().focus().toggleHeading({ level: 2 }).run()
        } else if (editor.isActive('heading', { level: 2 })) {
          return editor.chain().focus().toggleHeading({ level: 3 }).run()
        } else if (editor.isActive('heading', { level: 3 })) {
          return editor.chain().focus().setParagraph().run()
        } else {
          return editor.chain().focus().toggleHeading({ level: 1 }).run()
        }
      },
    }
  },
})
