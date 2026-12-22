import type { RefObject } from 'react'
import { Note, CheckItem, NOTE_COLORS, NoteColor, LinkMetadata, NoteSize } from '@/lib/types'
import type { RichTextEditorHandle } from '@/components/rich-text-editor'
import type { TitleSuggestion } from '@/hooks/use-title-suggestions'
import type { TagSuggestion } from '@/lib/ai/types'

export type NoteInspectorTab = 'connections' | 'ai' | 'details'

export interface NoteEditorState {
  title: string
  content: string
  checkItems: CheckItem[]
  labels: string[]
  images: string[]
  links: LinkMetadata[]
  color: NoteColor
  size: NoteSize

  showMarkdownPreview: boolean
  removedImageUrls: string[]
  isSaving: boolean
  isDirty: boolean
  lastSavedAt: Date | null
  autoSaveEnabled: boolean

  isProcessingAI: boolean
  /** Full page: the AI tab of the inspector is showing. Dialog: the AI side panel is open. */
  aiOpen: boolean
  /** Full page: the Details tab of the inspector is showing. */
  infoOpen: boolean
  /** Full page "Second Brain" inspector (right panel): open state and active tab, remembered. */
  inspectorOpen: boolean
  inspectorTab: NoteInspectorTab
  isGeneratingTitles: boolean
  titleSuggestions: TitleSuggestion[]
  dismissedTitleSuggestions: boolean
  isReformulating: boolean
  reformulationModal: {
    originalText: string
    reformulatedText: string
    option: string
  } | null
  previousContentForCopilot: string | null

  showReminderDialog: boolean
  currentReminder: Date | null

  showLinkDialog: boolean
  linkUrl: string

  comparisonNotes: Array<Partial<Note>>
  fusionNotes: Array<Partial<Note>>

  dismissedTags: string[]

  filteredSuggestions: TagSuggestion[]
  isAnalyzingSuggestions: boolean

  isMarkdown: boolean
  allImages: string[]
  /** Images extracted from the note body (not the cover) */
  contentImages: string[]
  /** URL de couverture explicite (images[0]), null si aucune */
  coverImage: string | null
  colorClasses: (typeof NOTE_COLORS)[keyof typeof NOTE_COLORS]
}

export interface NoteEditorActions {
  setTitle: (title: string) => void
  setDismissedTitleSuggestions: (dismissed: boolean) => void

  setContent: (content: string) => void
  /** Immediate content state (no 800ms debounce) — image paste, conversions, etc. */
  setContentImmediate: (content: string) => void

  setCheckItems: (items: CheckItem[]) => void
  handleCheckItem: (id: string) => void
  handleUpdateCheckItem: (id: string, text: string) => void
  handleAddCheckItem: () => void
  handleRemoveCheckItem: (id: string) => void

  setLabels: (labels: string[]) => void
  handleSelectGhostTag: (tag: string) => void
  handleDismissGhostTag: (tag: string) => void
  handleRemoveLabel: (label: string) => void

  setImages: (images: string[]) => void
  handleImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void
  handleRemoveImage: (index: number) => void
  /** Sets the cover image (under the title) without removing the image from the body */
  setCoverImage: (url: string) => void
  /** Removes the cover (images in the body stay) */
  clearCoverImage: () => void
  uploadImageFile: (file: File) => Promise<string>

  setLinks: (links: LinkMetadata[]) => void
  handleAddLink: () => Promise<void>
  handleRemoveLink: (index: number) => void

  setShowMarkdownPreview: (show: boolean) => void
  setIsMarkdown: (markdown: boolean) => void
  /** Switches the note to rich text in one step: applies the HTML at once */
  convertToRichText: (html: string) => void
  setColor: (color: NoteColor) => void
  setSize: (size: NoteSize) => void

  setShowReminderDialog: (show: boolean) => void
  setCurrentReminder: (date: Date | null) => void
  handleReminderSave: (date: Date) => Promise<void>
  handleRemoveReminder: () => Promise<void>

  setShowLinkDialog: (show: boolean) => void
  setLinkUrl: (url: string) => void

  handleGenerateTitles: () => Promise<void>
  handleSelectTitle: (title: string) => void

  handleReformulate: (option: 'clarify' | 'shorten' | 'improve') => Promise<void>
  handleApplyRefactor: () => void

  handleClarifyDirect: () => Promise<void>
  handleShortenDirect: () => Promise<void>
  handleImproveDirect: () => Promise<void>
  handleTransformMarkdown: () => Promise<void>

  handleSave: (opts?: { silent?: boolean; force?: boolean }) => Promise<boolean>
  handleSaveInPlace: (opts?: { silent?: boolean; force?: boolean }) => Promise<boolean>
  /** Save what is pending (live editor text included) before leaving the note; false = the save failed, stay. */
  flushPendingEdits: () => Promise<boolean>
  handleMakeCopy: () => Promise<void>

  setComparisonNotes: (notes: Array<Partial<Note>>) => void
  setFusionNotes: (notes: Array<Partial<Note>>) => void

  setReformulationModal: (modal: NoteEditorState['reformulationModal']) => void

  setIsDirty: (dirty: boolean) => void
  setAiOpen: (open: boolean) => void
  setInfoOpen: (open: boolean) => void
  setInspectorOpen: (open: boolean) => void
  /** Opens the inspector on a tab (full page). */
  openInspector: (tab: NoteInspectorTab) => void
  setIsGeneratingTitles: (generating: boolean) => void
  setIsAnalyzingSuggestions: (analyzing: boolean) => void
  setPreviousContentForCopilot: (content: string | null) => void
  toggleAutoSave: () => void
}

export interface NoteEditorContextValue {
  note: Note
  readOnly: boolean
  fullPage: boolean
  state: NoteEditorState
  actions: NoteEditorActions
  notebooks: Array<{ id: string; name: string; parentId?: string | null; color?: string | null }>
  globalLabels: Array<{ name: string }>
  fileInputRef: React.RefObject<HTMLInputElement | null>
  textareaRef: React.RefObject<HTMLTextAreaElement | null>
  richTextEditorRef: RefObject<RichTextEditorHandle | null>
}
