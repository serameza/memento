import type { Note } from '@/lib/types'

/** What someone else's shared note lets its recipient change. The rest belongs to the owner. */
export const SHARED_EDIT_FIELDS = [
  'title',
  'content',
  'checkItems',
  'images',
  'links',
  'type',
  'isMarkdown',
] as const

type SharedNoteFlags = Pick<Note, '_isShared' | '_sharePermission'>

/** Keeps the fields a recipient with "edit" may change; labels, colour, notebook… are dropped. */
export function pickSharedEditFields<T extends object>(data: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(data).filter(([key]) => (SHARED_EDIT_FIELDS as readonly string[]).includes(key)),
  ) as Partial<T>
}

export function sharedNoteFlags(permission: string | null | undefined): SharedNoteFlags {
  return { _isShared: true, _sharePermission: permission === 'edit' ? 'edit' : 'view' }
}

/** Shared with me without the right to change it. */
export function isReadOnlyShare(note: SharedNoteFlags): boolean {
  return Boolean(note._isShared) && note._sharePermission !== 'edit'
}
