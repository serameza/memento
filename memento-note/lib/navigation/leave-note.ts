'use client'

/**
 * Lets what stands outside the editor (the tabs) save the open note before switching to another
 * one. The full-page editor registers its own save while it is on screen.
 */
type SaveOpenNote = () => Promise<boolean>

let saveOpenNote: SaveOpenNote | null = null

export function registerOpenNote(save: SaveOpenNote) {
  saveOpenNote = save
  return () => {
    if (saveOpenNote === save) saveOpenNote = null
  }
}

/** False when the save failed: stay on the note, its text is not safe yet. */
export async function saveBeforeLeavingNote(): Promise<boolean> {
  return saveOpenNote ? saveOpenNote() : true
}
