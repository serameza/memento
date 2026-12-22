export const PROPERTY_TYPES = [
  'text',
  'number',
  'date',
  'select',
  'multiselect',
  'checkbox',
  'relation',
] as const

export type PropertyType = (typeof PROPERTY_TYPES)[number]

export const MAX_PROPERTIES_PER_NOTEBOOK = 15

export type StructuredViewMode = 'list' | 'table' | 'kanban' | 'gallery' | 'calendar'

export type NotebookViewSettings = {
  kanbanGroupPropertyId?: string | null
}

export type SchemaProperty = {
  id: string
  name: string
  type: PropertyType
  options: string[]
  position: number
}

export type NotebookSchemaPayload = {
  id: string
  notebookId: string
  viewSettings: NotebookViewSettings
  properties: SchemaProperty[]
}

export type NotePropertyValues = Record<string, unknown>

export type ColumnFilterOperator = 'contains' | 'equals' | 'empty'

export type ColumnFilter = {
  propertyId: string
  operator: ColumnFilterOperator
  value?: string
}

export type SortDirection = 'asc' | 'desc'

export type ColumnSort = {
  propertyId: 'title' | 'updatedAt' | string
  direction: SortDirection
}
