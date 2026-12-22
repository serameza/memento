export type DashboardPathType =
  | 'continue'
  | 'connect'
  | 'bridge'
  | 'research'
  | 'organize'
  | 'explore'
  | 'review'
  | 'resurface'
  | 'daily'
  | 'add-link'

export interface DashboardPath {
  id: string
  type: DashboardPathType
  priority: number
  title: string
  description: string
  actionKey: string
  noteId?: string
  note2Id?: string
  notebookId?: string
  clusterAId?: number
  clusterBId?: number
  agentSuggestionId?: string
  insightId?: string
  snippet?: string
  score?: number
}
