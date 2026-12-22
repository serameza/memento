/**
 * One guided tour at a time. The welcome wizard runs first; the short writing tips wait until the
 * wizard is finished ("Done") and show once, on the first note the user opens.
 * State lives in localStorage, per user: 'pending' (wizard finished, tips not yet seen) then 'done'.
 */
type EditorHintsState = 'pending' | 'done'

/** Fired when the state changes, so the tips can start watching right when the wizard ends. */
export const EDITOR_HINTS_EVENT = 'memento-editor-hints-state'

const keyFor = (userKey: string) => `memento_editor_hints:${userKey}`

export function getEditorHintsState(userKey: string): EditorHintsState | null {
  try {
    const value = window.localStorage.getItem(keyFor(userKey))
    return value === 'pending' || value === 'done' ? value : null
  } catch {
    return null
  }
}

export function setEditorHintsState(userKey: string, state: EditorHintsState): void {
  try {
    window.localStorage.setItem(keyFor(userKey), state)
  } catch {
    /* storage unavailable: the tips simply do not show */
  }
  window.dispatchEvent(new Event(EDITOR_HINTS_EVENT))
}
