/**
 * Memento MCP Server - Input Validation
 *
 * Validates all tool inputs before processing.
 * Uses Zod schemas for type-safe validation.
 */

import { z } from 'zod'
import DOMPurify from 'isomorphic-dompurify'

// ═══════════════════════════════════════════════════════════════
// Common Validators
// ═══════════════════════════════════════════════════════════════

/**
 * Safe string validator (no HTML tags, limited length)
 */
export const safeStringSchema = z
  .string()
  .max(10000)
  .transform((s) => s.trim())
  .refine((s) => !/<[^>]*>/g.test(s), {
    message: 'String must not contain HTML tags',
  })

/**
 * ID validator (UUID or custom ID format)
 */
export const idSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-zA-Z0-9_-]+$/, {
    message: 'ID must contain only alphanumeric characters, hyphens, and underscores',
  })

/**
 * UUID validator
 */
export const uuidSchema = z.string().uuid()

/**
 * Title validator (with emoji support)
 */
export const titleSchema = z
  .string()
  .min(1)
  .max(500)
  .transform((s) => s.trim())

/**
 * Content validator (Markdown-safe, reasonable length)
 */
export const contentSchema = z
  .string()
  .max(1000000) // 1MB limit
  .transform((s) => s.trim())

/**
 * Color validator
 */
export const colorSchema = z.enum([
  'default',
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
  'gray',
])

/**
 * Note type validator
 */
export const noteTypeSchema = z.enum(['text', 'markdown', 'richtext', 'checklist'])

/**
 * Size validator
 */
export const sizeSchema = z.enum(['small', 'medium', 'large'])

/**
 * Boolean validator with default
 */
export const boolSchema = (defaultValue = false) =>
  z
    .boolean()
    .optional()
    .default(defaultValue)
    .transform((v) => (typeof v === 'boolean' ? v : defaultValue))

/**
 * Date/ISO string validator
 */
const DEFAULT_TIMEZONE = process.env.DEFAULT_TIMEZONE || 'Europe/Paris'

/** Offset in minutes of `timeZone` at the given UTC instant (e.g. +60 for Paris in winter). */
function zoneOffsetMinutes(utcMs, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(new Date(utcMs))
      .map((p) => [p.type, p.value]),
  )
  const asUtc = Date.UTC(
    +parts.year,
    +parts.month - 1,
    +parts.day,
    +parts.hour,
    +parts.minute,
    +parts.second,
  )
  return Math.round((asUtc - utcMs) / 60000)
}

/**
 * Date-time for reminders and filters. Accepts an offset (`2026-11-20T09:00:00+01:00`), UTC (`…Z`),
 * a local time without offset (`2026-11-20T09:00`, read in Europe/Paris) or a bare date
 * (`2026-11-20`, 09:00 Paris). Always normalised to a UTC ISO string.
 */
export function normalizeDateTime(value) {
  if (typeof value !== 'string') return null
  const v = value.trim()
  const m = v.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?(Z|[+-]\d{2}:?\d{2})?$/i,
  )
  if (!m) return null
  const [, y, mo, d, h = '09', mi = '00', sec = '00', zone] = m
  if (zone) {
    const date = new Date(v.replace(' ', 'T'))
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
  }
  const wallMs = Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec)
  if (Number.isNaN(wallMs)) return null
  // Two passes so a time next to a DST change still lands on the right offset.
  let utcMs = wallMs - zoneOffsetMinutes(wallMs, DEFAULT_TIMEZONE) * 60000
  utcMs = wallMs - zoneOffsetMinutes(utcMs, DEFAULT_TIMEZONE) * 60000
  return new Date(utcMs).toISOString()
}

export const isoDateSchema = z
  .string()
  .transform((value, ctx) => {
    const iso = normalizeDateTime(value)
    if (!iso) {
      ctx.addIssue({
        code: 'custom',
        message: `Invalid date "${value}". Use ISO 8601, e.g. 2026-11-20T09:00:00+01:00, 2026-11-20T09:00 (Paris time) or 2026-11-20.`,
      })
      return z.NEVER
    }
    return iso
  })
  .optional()
  .nullable()

/**
 * Labels array validator
 */
export const labelsSchema = z.array(z.string().min(1).max(100)).max(50).optional().nullable()

/**
 * CheckItems validator
 */
export const checkItemSchema = z.object({
  id: z.string().min(1).max(100),
  text: z.string().min(1).max(1000),
  checked: z.boolean(),
})

export const checkItemsSchema = z.array(checkItemSchema).max(100).optional().nullable()

/**
 * Images array validator
 */
export const imagesSchema = z.array(z.string().url().max(2000)).max(50).optional().nullable()

/**
 * Links array validator
 */
export const linksSchema = z.array(z.string().url().max(2000)).max(50).optional().nullable()

/**
 * Reminder recurrence validator
 */
export const recurrenceSchema = z
  .enum(['daily', 'weekly', 'monthly', 'yearly'])
  .optional()
  .nullable()

// ═══════════════════════════════════════════════════════════════
// Tool-specific Schemas
// ═══════════════════════════════════════════════════════════════

/**
 * create_note input schema
 */
export const createNoteSchema = z.object({
  title: titleSchema.optional(),
  content: contentSchema,
  color: colorSchema.default('default'),
  type: noteTypeSchema.default('richtext'),
  checkItems: checkItemsSchema,
  labels: labelsSchema,
  isPinned: boolSchema(false),
  isArchived: boolSchema(false),
  images: imagesSchema,
  links: linksSchema,
  reminder: isoDateSchema,
  isReminderDone: boolSchema(false),
  reminderRecurrence: recurrenceSchema,
  reminderLocation: z.string().max(500).optional().nullable(),
  isMarkdown: boolSchema(false), // Deprecated
  size: sizeSchema.default('small'),
  notebookId: idSchema.optional().nullable(),
})

/**
 * get_notes input schema
 */
export const getNotesSchema = z.object({
  includeArchived: boolSchema(false),
  search: z.string().max(500).optional().nullable(),
  notebookId: idSchema.optional().nullable(),
  fullDetails: boolSchema(false),
  limit: z.number().int().min(1).max(500).default(100),
})

/**
 * get_note input schema
 */
export const getNoteSchema = z.object({
  id: idSchema,
})

/**
 * expectedRevision: the `revision` returned by a read (ISO date of Note.contentUpdatedAt).
 * Its date validity is checked by the tool handler (InvalidParams).
 */
export const expectedRevisionSchema = z.string().max(64).optional()

/**
 * update_note input schema
 */
export const updateNoteSchema = z.object({
  id: idSchema,
  expectedRevision: expectedRevisionSchema,
  title: titleSchema.optional(),
  content: contentSchema.optional(),
  color: colorSchema.optional(),
  type: noteTypeSchema.optional(),
  checkItems: checkItemsSchema,
  labels: labelsSchema,
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  images: imagesSchema,
  links: linksSchema,
  reminder: isoDateSchema,
  isReminderDone: z.boolean().optional(),
  reminderRecurrence: recurrenceSchema,
  reminderLocation: z.string().max(500).optional().nullable(),
  isMarkdown: z.boolean().optional(),
  size: sizeSchema.optional(),
  notebookId: idSchema.optional().nullable(),
})

/**
 * append_to_note input schema
 */
export const appendToNoteSchema = z.object({
  id: idSchema,
  content: contentSchema,
  expectedRevision: expectedRevisionSchema,
})

/**
 * find_and_update_note input schema
 */
export const findAndUpdateNoteSchema = z.object({
  query: z.string().min(1).max(500),
  newContent: contentSchema,
  operation: z.enum(['append', 'prepend', 'replace']).optional(),
  expectedRevision: expectedRevisionSchema,
})

/**
 * delete_note input schema
 */
export const deleteNoteSchema = z.object({
  id: idSchema,
})

/**
 * search_notes input schema
 */
export const searchNotesSchema = z.object({
  query: z.string().min(1).max(500),
  notebookId: idSchema.optional().nullable(),
  includeArchived: boolSchema(false),
})

/**
 * move_note input schema
 */
export const moveNoteSchema = z.object({
  id: idSchema,
  notebookId: idSchema.optional().nullable(),
})

/**
 * toggle_pin input schema
 */
export const togglePinSchema = z.object({
  id: idSchema,
})

/**
 * toggle_archive input schema
 */
export const toggleArchiveSchema = z.object({
  id: idSchema,
})

/**
 * batch_move_notes input schema
 */
export const batchMoveNotesSchema = z.object({
  ids: z.array(idSchema).min(1).max(100),
  notebookId: idSchema.optional().nullable(),
})

/**
 * batch_delete_notes input schema
 */
export const batchDeleteNotesSchema = z.object({
  ids: z.array(idSchema).min(1).max(100),
})

/**
 * create_notebook input schema
 */
export const createNotebookSchema = z.object({
  name: z.string().min(1).max(200),
  color: z.string().max(50).default('#3B82F6'),
  icon: z.string().max(50).optional().nullable(),
  parentId: idSchema.optional().nullable(),
  order: z.number().int().optional(),
})

/**
 * get_notebooks input schema
 */
export const getNotebooksSchema = z.object({})

/**
 * get_notebook input schema
 */
export const getNotebookSchema = z.object({
  id: idSchema,
})

/**
 * update_notebook input schema
 */
export const updateNotebookSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(200).optional(),
  color: z.string().max(50).optional().nullable(),
  icon: z.string().max(50).optional().nullable(),
  order: z.number().int().optional(),
  parentId: idSchema.optional().nullable(),
})

/**
 * delete_notebook input schema
 */
export const deleteNotebookSchema = z.object({
  id: idSchema,
  force: z.boolean().optional().default(false),
})

/**
 * reorder_notebooks input schema
 */
export const reorderNotebooksSchema = z.object({
  notebookIds: z.array(idSchema).min(1).max(500),
})

/**
 * get_notebook_hierarchy input schema
 */
export const getNotebookHierarchySchema = z.object({
  rootId: idSchema.optional().nullable(),
})

/**
 * create_label input schema
 */
export const createLabelSchema = z.object({
  name: z.string().min(1).max(100),
  color: z.string().max(50).optional().nullable(),
  notebookId: idSchema,
})

/**
 * get_labels input schema
 */
export const getLabelsSchema = z.object({
  notebookId: idSchema.optional().nullable(),
})

/**
 * update_label input schema
 */
export const updateLabelSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(100).optional(),
  color: colorSchema.optional(),
})

/**
 * delete_label input schema
 */
export const deleteLabelSchema = z.object({
  id: idSchema,
})

/**
 * get_due_reminders input schema
 */
export const getDueRemindersSchema = z.object({})

/**
 * export_notes input schema
 */
export const exportNotesSchema = z.object({})

/**
 * import_notes input schema
 */
export const importNotesSchema = z.object({
  data: z.object({
    version: z.string().optional(),
    data: z
      .object({
        notes: z.array(z.any()).optional(),
        labels: z.array(z.any()).optional(),
        notebooks: z.array(z.any()).optional(),
      })
      .optional(),
  }),
})

/**
 * find_similar_notes input schema
 */
export const findSimilarNotesSchema = z.object({
  id: idSchema,
  limit: z.number().int().min(1).max(50).default(10),
  threshold: z.number().min(0).max(1).default(0.7),
})

/**
 * get_memory_echo_insights input schema
 */
export const getMemoryEchoInsightsSchema = z.object({
  includeViewed: boolSchema(false),
  includeDismissed: boolSchema(false),
  limit: z.number().int().min(1).max(100).default(20),
})

/**
 * dismiss_memory_echo_insight input schema
 */
export const dismissMemoryEchoInsightSchema = z.object({
  id: idSchema,
  viewed: boolSchema(true),
  dismissed: boolSchema(true),
})

/**
 * get_notes_by_label input schema
 */
export const getNotesByLabelSchema = z.object({
  label: z.string().min(1).max(100),
  notebookId: idSchema.optional().nullable(),
  includeArchived: boolSchema(false),
  limit: z.number().int().min(1).max(500).default(100),
})

/**
 * get_note_statistics input schema
 */
export const getNoteStatisticsSchema = z.object({
  includeArchived: boolSchema(false),
  includeTrashed: boolSchema(false),
})

/**
 * get_upcoming_reminders input schema
 */
export const getUpcomingRemindersSchema = z.object({
  hours: z.number().int().min(1).max(168).default(24),
  includeDone: boolSchema(false),
  limit: z.number().int().min(1).max(500).default(100),
})

/**
 * update_reminder input schema
 */
export const updateReminderSchema = z.object({
  id: idSchema,
  reminder: isoDateSchema,
  isReminderDone: z.boolean().optional(),
  reminderRecurrence: recurrenceSchema,
  reminderLocation: z.string().max(500).optional().nullable(),
})

// ═══════════════════════════════════════════════════════════════
// Schema Registry
// ═══════════════════════════════════════════════════════════════

/**
 * Tool schema registry
 */
export const trashNoteSchema = z.object({ id: idSchema })
export const restoreNoteSchema = z.object({ id: idSchema })
export const getTrashSchema = z.object({})

export const toolSchemas = {
  trash_note: trashNoteSchema,
  restore_note: restoreNoteSchema,
  get_trash: getTrashSchema,
  create_note: createNoteSchema,
  get_notes: getNotesSchema,
  get_note: getNoteSchema,
  update_note: updateNoteSchema,
  append_to_note: appendToNoteSchema,
  find_and_update_note: findAndUpdateNoteSchema,
  delete_note: deleteNoteSchema,
  search_notes: searchNotesSchema,
  move_note: moveNoteSchema,
  toggle_pin: togglePinSchema,
  toggle_archive: toggleArchiveSchema,
  batch_move_notes: batchMoveNotesSchema,
  batch_delete_notes: batchDeleteNotesSchema,
  create_notebook: createNotebookSchema,
  get_notebooks: getNotebooksSchema,
  get_notebook: getNotebookSchema,
  update_notebook: updateNotebookSchema,
  delete_notebook: deleteNotebookSchema,
  reorder_notebooks: reorderNotebooksSchema,
  get_notebook_hierarchy: getNotebookHierarchySchema,
  create_label: createLabelSchema,
  get_labels: getLabelsSchema,
  update_label: updateLabelSchema,
  delete_label: deleteLabelSchema,
  get_due_reminders: getDueRemindersSchema,
  export_notes: exportNotesSchema,
  import_notes: importNotesSchema,
  find_similar_notes: findSimilarNotesSchema,
  get_memory_echo_insights: getMemoryEchoInsightsSchema,
  dismiss_memory_echo_insight: dismissMemoryEchoInsightSchema,
  get_notes_by_label: getNotesByLabelSchema,
  get_note_statistics: getNoteStatisticsSchema,
  get_upcoming_reminders: getUpcomingRemindersSchema,
  update_reminder: updateReminderSchema,
}

// ═══════════════════════════════════════════════════════════════
// Validation Functions
// ═══════════════════════════════════════════════════════════════

/**
 * Validate tool input against its schema
 *
 * @param {string} toolName - Name of the tool
 * @param {object} input - Input data to validate
 * @returns {{ success: boolean, data?: object, errors?: array }}
 */
export function validateToolInput(toolName, input) {
  const schema = toolSchemas[toolName]

  if (!schema) {
    return {
      success: false,
      errors: [{ message: `Unknown tool: ${toolName}` }],
    }
  }

  try {
    const data = schema.parse(input)
    return { success: true, data }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        success: false,
        errors: error.issues.map((e) => ({
          field: e.path.join('.'),
          message: e.message,
          code: e.code,
        })),
      }
    }
    return {
      success: false,
      errors: [{ message: error.message || 'Validation failed' }],
    }
  }
}

/**
 * Sanitize HTML tags from string
 * (Basic sanitization - for production, use a library like sanitize-html)
 */
export function sanitizeHtml(input) {
  if (typeof input !== 'string') return input
  return input.replace(/<[^>]*>/g, '')
}

/**
 * Plain strings (titles, names, queries, label names) are stored and shown as text — the web app
 * escapes them — so they are kept as written: `Budget <10k et >5k` must stay intact. Only control
 * characters that no one types are removed.
 */
export function cleanPlainText(input) {
  if (typeof input !== 'string') return input
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
}

/** Attributes of the editor's own blocks that DOMPurify's HTML profile would drop (data-* are kept by default). */
const NOTE_EXTRA_ATTRS = ['cols', 'index', 'target', 'rel', 'checked', 'colwidth', 'start']
const HTML_TAG_RE = /<\/?[a-z][a-z0-9-]*(?:\s[^>]*)?\/?>/i

/**
 * Note body written by an agent. It is the note's real content, so it is NOT stripped of its markup:
 * HTML goes through DOMPurify (same profile as the web app's rendering: scripts, event handlers and
 * javascript: URLs removed, the editor's blocks kept); Markdown or plain text (no tag) is left as is.
 */
const LOOKS_LIKE_HTML_RE = /^\s*<(?:!--|[a-z][a-z0-9-]*[\s>/])/i
const DANGEROUS_MARKUP_RE =
  /<\s*\/?\s*(?:script|iframe|object|embed|style|form|base|link|meta)\b|\son\w+\s*=|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html/i

export function sanitizeNoteContent(input) {
  if (typeof input !== 'string' || !HTML_TAG_RE.test(input)) return input
  // Markdown with an inline tag here and there (`<br>`, `<kbd>`, `<u>`): serialising it through
  // DOMPurify would turn every `>` of a quote into `&gt;`. Leave it as written unless it carries
  // something dangerous.
  if (!LOOKS_LIKE_HTML_RE.test(input) && !DANGEROUS_MARKUP_RE.test(input)) return input
  return DOMPurify.sanitize(input, {
    USE_PROFILES: { html: true },
    ADD_ATTR: NOTE_EXTRA_ATTRS,
    FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'link', 'meta', 'base'],
  })
}

/**
 * Sanitize object recursively. Plain strings (titles, names, queries) are kept as written (see
 * cleanPlainText); `content` / `newContent` are note bodies and keep their safe markup (see
 * sanitizeNoteContent).
 */
export function sanitizeObject(obj, options = {}, key = '') {
  if (typeof obj === 'string') {
    return key === 'content' || key === 'newContent'
      ? sanitizeNoteContent(obj)
      : cleanPlainText(obj)
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeObject(item, options, key))
  }

  if (obj && typeof obj === 'object') {
    const sanitized = {}
    for (const [k, value] of Object.entries(obj)) {
      sanitized[k] = sanitizeObject(value, options, k)
    }
    return sanitized
  }

  return obj
}

/**
 * Check for potential XSS attacks
 */
export function checkXSS(input) {
  const xssPatterns = [
    /<script/i,
    /javascript:/i,
    /<[^>]*\son\w+\s*=/i, // onclick=, onload=… inside a tag only (plain text like "options =" is fine)
    /<iframe/i,
    /<object/i,
    /<embed/i,
  ]

  const str = typeof input === 'string' ? input : JSON.stringify(input)

  for (const pattern of xssPatterns) {
    if (pattern.test(str)) {
      return true
    }
  }

  return false
}

/**
 * Validate and sanitize tool input
 *
 * @param {string} toolName - Name of the tool
 * @param {object} input - Input data
 * @returns {{ success: boolean, data?: object, errors?: array, sanitized?: object }}
 */
export function validateAndSanitize(toolName, input) {
  // No blanket "XSS" refusal: a search for "javascript:" or a note about <script> tags is
  // legitimate. Note bodies are sanitised by sanitizeNoteContent; other strings are plain text.

  // Validate against schema
  const validation = validateToolInput(toolName, input)

  if (!validation.success) {
    return validation
  }

  // Sanitize output
  const sanitized = sanitizeObject(validation.data)

  return {
    success: true,
    data: sanitized,
    sanitized,
  }
}

export default {
  toolSchemas,
  validateToolInput,
  validateAndSanitize,
  sanitizeHtml,
  sanitizeObject,
  checkXSS,
}
