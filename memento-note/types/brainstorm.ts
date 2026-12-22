export type NoteRefRelation =
  'derived_from' | 'opposes' | 'extends' | 'synthesizes' | 'transposes' | 'none_found'
export type NoteRefVerdict = 'accepted' | 'dismissed' | 'unresolved'
export type NoteRefVisibility = 'public' | 'participants' | 'owner_only'

export interface BrainstormNoteRef {
  id: string
  ideaId: string
  noteId: string | null
  relation: NoteRefRelation
  explanation: string
  verdict: NoteRefVerdict
  visibility: NoteRefVisibility
  note?: { id: string; title: string | null } | null
}

export interface BrainstormIdea {
  id: string
  sessionId: string
  waveNumber: number
  title: string
  description: string
  connectionToSeed: string | null
  noveltyScore: number | null
  parentIdeaId: string | null
  convertedToNoteId: string | null
  relatedNoteIds: string | null
  status: 'active' | 'dismissed' | 'converted'
  positionX: number | null
  positionY: number | null
  isStarred: boolean
  createdBy: string | null
  createdByType: 'ai' | 'human' | null
  createdAt: Date
  children?: BrainstormIdea[]
  noteRefs?: BrainstormNoteRef[]
  creator?: { id: string; name: string | null; image: string | null } | null
}

export interface BrainstormActivityItem {
  id: string
  action: string
  details: Record<string, any> | null
  createdAt: string
  user: { name: string | null; image: string | null } | null
}

export interface BrainstormSession {
  id: string
  seedIdea: string
  sourceNoteId: string | null
  contextNoteIds: string | null
  exportedNoteId: string | null
  userId: string
  isPublic?: boolean
  guestCanEdit?: boolean
  createdAt: Date
  updatedAt: Date
  ideas: BrainstormIdea[]
  sourceNote?: { id: string; title: string | null } | null
  exportedNote?: { id: string; title: string | null } | null
}

export interface BrainstormSessionListItem {
  id: string
  seedIdea: string
  sourceNoteId: string | null
  exportedNoteId: string | null
  createdAt: Date
  updatedAt: Date
  totalIdeas: number
  activeIdeas: number
}
