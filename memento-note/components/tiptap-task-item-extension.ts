import { TaskItem } from '@tiptap/extension-task-item'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { parseTaskPriority, type TaskDetails } from '@/lib/tasks/types'
import { parseDayKey } from '@/lib/utils/format-localized-date'

export interface TaskDetailsRequest extends TaskDetails {
  pos: number
  rect: DOMRect
}

/** Text of the button (empty: no date), its tooltip, and whether the date has passed. */
export type DescribeTask = (details: TaskDetails) => {
  label: string
  title: string
  overdue: boolean
}

interface TaskDetailsOptions {
  /** The date and priority button of a task was pressed. */
  onOpenDetails: (request: TaskDetailsRequest) => void
  describe: DescribeTask
}

const detailsOf = (node: ProseMirrorNode): TaskDetails => ({
  due: node.attrs.due,
  priority: node.attrs.priority,
})

/** The editor's task, plus a deadline and a priority kept in the note (`data-due`, `data-priority`). */
export const TaskItemWithDetails = TaskItem.extend<
  ReturnType<NonNullable<typeof TaskItem.config.addOptions>> & TaskDetailsOptions
>({
  addOptions() {
    return {
      ...this.parent!(),
      onOpenDetails: () => {},
      describe: () => ({ label: '', title: '', overdue: false }),
    }
  },

  addAttributes() {
    return {
      ...this.parent?.(),
      due: {
        default: null,
        keepOnSplit: false,
        parseHTML: (element: HTMLElement) => parseDayKey(element.getAttribute('data-due')),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.due ? { 'data-due': attributes.due } : {},
      },
      priority: {
        default: null,
        keepOnSplit: false,
        parseHTML: (element: HTMLElement) =>
          parseTaskPriority(element.getAttribute('data-priority')),
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.priority ? { 'data-priority': attributes.priority } : {},
      },
    }
  },

  addNodeView() {
    const createView = this.parent?.()
    const { onOpenDetails, describe } = this.options
    if (!createView) return null

    return (props) => {
      const view = createView(props)
      const { editor, getPos } = props
      const button = document.createElement('button')
      button.type = 'button'
      button.contentEditable = 'false'
      button.dir = 'auto'
      button.className = 'task-details'

      const render = (node: ProseMirrorNode) => {
        const details = detailsOf(node)
        const { label, title, overdue } = describe(details)
        button.textContent = label
        button.title = title
        button.setAttribute('aria-label', label ? `${label}, ${title}` : title)
        button.dataset.priority = details.priority ?? ''
        button.dataset.overdue = String(overdue && !node.attrs.checked)
        button.dataset.empty = String(!details.due && !details.priority)
      }
      render(props.node)

      // Not a click in the text: the selection stays where it is.
      button.addEventListener('mousedown', (event) => {
        event.preventDefault()
        event.stopPropagation()
      })
      button.addEventListener('click', () => {
        const pos = typeof getPos === 'function' ? getPos() : undefined
        const node = pos === undefined ? null : editor.state.doc.nodeAt(pos)
        if (pos === undefined || !node || !editor.isEditable) return
        onOpenDetails({ ...detailsOf(node), pos, rect: button.getBoundingClientRect() })
      })
      ;(view.dom as HTMLElement).append(button)

      return {
        ...view,
        update: (node, decorations, innerDecorations) => {
          const updated = view.update?.(node, decorations, innerDecorations) ?? false
          if (updated) render(node)
          return updated
        },
      }
    }
  },
})
