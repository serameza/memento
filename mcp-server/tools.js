/**
 * Memento MCP Server - Tool Definitions & Handlers
 *
 * Fast, minimal overhead. All queries filter trashed notes.
 * Compact JSON output. Direct DB lookups.
 */

import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js'
import { requestContext } from './request-context.js'
import { mcpErrorContent, McpErrors } from './errors.js'
import { validateAndSanitize } from './validation.js'

const DEFAULT_SEARCH_LIMIT = 50
const DEFAULT_NOTES_LIMIT = 100
const MAX_NOTES_LIMIT = 500

const NOTE_COLORS = 'default, red, orange, yellow, green, teal, blue, purple, pink, gray'
const LABEL_COLORS = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'gray']

// Note.checkItems / labels / images / links are JSON strings in the database (same as the web app).
function parseJsonField(value) {
  if (value == null || typeof value !== 'string') return value ?? null
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

function toJsonField(value) {
  if (value == null) return null
  return typeof value === 'string' ? value : JSON.stringify(value)
}

// Same palette and hash as getHashColor in memento-note/lib/utils.ts.
function hashLabelColor(name) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  const colorful = LABEL_COLORS.filter((c) => c !== 'gray')
  return colorful[Math.abs(hash) % colorful.length]
}

// Optimistic-concurrency token: Note.contentUpdatedAt as an ISO string (ms precision, same as the DB column).
export function toRevision(value) {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export function parseNote(dbNote) {
  if (!dbNote) return null
  return {
    ...dbNote,
    revision: toRevision(dbNote.contentUpdatedAt),
    checkItems: parseJsonField(dbNote.checkItems),
    labels: parseJsonField(dbNote.labels),
    images: parseJsonField(dbNote.images),
    links: parseJsonField(dbNote.links),
  }
}

export function parseNoteLightweight(dbNote) {
  if (!dbNote) return null
  const parsedImages = parseJsonField(dbNote.images)
  const parsedLabels = parseJsonField(dbNote.labels)
  const parsedCheckItems = parseJsonField(dbNote.checkItems)
  const images = Array.isArray(parsedImages) ? parsedImages : []
  const labels = Array.isArray(parsedLabels) ? parsedLabels : null
  const checkItems = Array.isArray(parsedCheckItems) ? parsedCheckItems : []
  return {
    id: dbNote.id,
    title: dbNote.title,
    content:
      dbNote.content?.length > 200 ? dbNote.content.substring(0, 200) + '...' : dbNote.content,
    color: dbNote.color,
    type: dbNote.type,
    isPinned: dbNote.isPinned,
    isArchived: dbNote.isArchived,
    hasImages: images.length > 0,
    imageCount: images.length,
    labels,
    hasCheckItems: checkItems.length > 0,
    checkItemsCount: checkItems.length,
    reminder: dbNote.reminder,
    isReminderDone: dbNote.isReminderDone,
    isMarkdown: dbNote.isMarkdown,
    size: dbNote.size,
    createdAt: dbNote.createdAt,
    updatedAt: dbNote.updatedAt,
    revision: toRevision(dbNote.contentUpdatedAt),
    notebookId: dbNote.notebookId,
  }
}

/**
 * Search words -> tsquery lexemes for the `simple`, unaccented "tsv" column: lower case, accents
 * removed (same as memento_unaccent), French plural endings dropped, prefix match (`reunion:*`
 * matches réunion, réunions). Only letters and digits reach the query.
 */
export function searchTerms(query) {
  const words = String(query || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
  // "l'équipe", "d'un": single letters only narrow nothing; keep them when they are all there is.
  const meaningful = words.filter((w) => w.length > 1)
  const source = meaningful.length > 0 ? meaningful : words
  const seen = new Set()
  const out = []
  for (let w of source) {
    if (w.length > 4 && /(?:[^s]s|x)$/.test(w)) w = w.slice(0, -1) // reunions -> reunion
    if (seen.has(w)) continue
    seen.add(w)
    out.push(`${w}:*`)
    if (out.length >= 12) break
  }
  return out
}

function textResult(data) {
  return {
    content: [{ type: 'text', text: JSON.stringify(data) }],
  }
}

// ─── Tool Definitions ──────────────────────────────────────────────────────

const toolDefinitions = [
  // ═══ NOTES ═══
  {
    name: 'create_note',
    description:
      'Create a new note. Set content (required), optional title, color, labels, notebook assignment, reminder, or checklist items.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Note title' },
        content: { type: 'string', description: 'Note body text (required)' },
        color: { type: 'string', description: `Color: ${NOTE_COLORS}`, default: 'default' },
        type: {
          type: 'string',
          enum: ['text', 'markdown', 'richtext', 'checklist'],
          description:
            'Note type. "text" = plain text, "markdown" = Markdown rendered, "richtext" = rich text editor (default), "checklist" = interactive checklist',
          default: 'richtext',
        },
        checkItems: {
          type: 'array',
          description: 'Checklist items (when type=checklist)',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              text: { type: 'string' },
              checked: { type: 'boolean' },
            },
            required: ['id', 'text', 'checked'],
          },
        },
        labels: { type: 'array', description: 'Tags/labels', items: { type: 'string' } },
        isPinned: { type: 'boolean', description: 'Pin to top', default: false },
        isArchived: { type: 'boolean', description: 'Create as archived', default: false },
        images: { type: 'array', description: 'Image URLs', items: { type: 'string' } },
        links: { type: 'array', description: 'Attached URLs', items: { type: 'string' } },
        reminder: { type: 'string', description: 'Reminder datetime (ISO 8601)' },
        isReminderDone: { type: 'boolean', default: false },
        reminderRecurrence: { type: 'string', description: 'daily, weekly, monthly, yearly' },
        reminderLocation: { type: 'string', description: 'Location string' },
        isMarkdown: {
          type: 'boolean',
          description: '(Deprecated — use type="markdown" instead) Render as markdown',
          default: false,
        },
        size: { type: 'string', enum: ['small', 'medium', 'large'], default: 'small' },
        notebookId: { type: 'string', description: 'Assign to notebook' },
      },
      required: ['content'],
    },
  },
  {
    name: 'get_notes',
    description:
      'List notes. Returns lightweight format by default (truncated content, no images). Use fullDetails=true for full payloads. Each note has a `revision` to pass as `expectedRevision` when writing it.',
    inputSchema: {
      type: 'object',
      properties: {
        includeArchived: { type: 'boolean', description: 'Include archived notes', default: false },
        search: { type: 'string', description: 'Keyword filter on title/content' },
        notebookId: {
          type: 'string',
          description: 'Filter by notebook. Use "inbox" for unfiled notes.',
        },
        fullDetails: {
          type: 'boolean',
          description: 'Full payload including images',
          default: false,
        },
        limit: {
          type: 'number',
          description: `Max results (default ${DEFAULT_NOTES_LIMIT})`,
          default: DEFAULT_NOTES_LIMIT,
        },
      },
    },
  },
  {
    name: 'get_note',
    description:
      'Get a single note by ID with full details. The result includes `revision`; pass it as `expectedRevision` when you write the note back.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Note ID' } },
      required: ['id'],
    },
  },
  {
    name: 'update_note',
    description:
      'Update a note. Only fields you include will be changed. Always pass `expectedRevision` (the `revision` from your last read of the note): if the user edited the note since, the update is refused and nothing is written, so re-read with get_note and re-apply your change.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Note ID' },
        expectedRevision: {
          type: 'string',
          description:
            'The `revision` (ISO date) returned when you last read this note. The write is refused if the note changed since.',
        },
        title: { type: 'string' },
        content: { type: 'string' },
        color: { type: 'string', description: `One of: ${NOTE_COLORS}` },
        type: {
          type: 'string',
          enum: ['text', 'markdown', 'richtext', 'checklist'],
          description:
            'Note type. "text" = plain text, "markdown" = Markdown rendered, "richtext" = rich text editor, "checklist" = interactive checklist',
        },
        checkItems: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              text: { type: 'string' },
              checked: { type: 'boolean' },
            },
          },
        },
        labels: { type: 'array', items: { type: 'string' } },
        isPinned: { type: 'boolean' },
        isArchived: { type: 'boolean' },
        images: { type: 'array', items: { type: 'string' } },
        links: { type: 'array', items: { type: 'string' } },
        reminder: { type: 'string', description: 'ISO 8601 datetime' },
        isReminderDone: { type: 'boolean' },
        reminderRecurrence: { type: 'string' },
        reminderLocation: { type: 'string' },
        isMarkdown: { type: 'boolean', description: '(Deprecated — use type="markdown" instead)' },
        size: { type: 'string', enum: ['small', 'medium', 'large'] },
        notebookId: { type: 'string' },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete_note',
    description:
      'Move a note to the trash (same as trash_note; restorable with restore_note). Nothing is deleted for good through MCP.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Note ID' } },
      required: ['id'],
    },
  },
  {
    name: 'search_notes',
    description:
      'Search notes by keywords in title and content (accents and case ignored; plurals and word beginnings match: "réunions" finds "réunion"). All words are required first; if nothing matches, notes with any of the words are returned, best first. Also matches notes whose label contains the query. Returns lightweight format (each note has a `revision`, to pass as `expectedRevision` when writing it).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query' },
        notebookId: { type: 'string', description: 'Limit to a notebook' },
        includeArchived: {
          type: 'boolean',
          default: false,
          description: 'Also search archived notes',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'move_note',
    description: 'Move a note to a notebook. Set notebookId to null to move to Inbox.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Note ID' },
        notebookId: { type: 'string', description: 'Target notebook ID, or null for Inbox' },
      },
      required: ['id'],
    },
  },
  {
    name: 'batch_move_notes',
    description: 'Move multiple notes to a notebook simultaneously.',
    inputSchema: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' }, description: 'Array of Note IDs' },
        notebookId: { type: 'string', description: 'Target notebook ID, or null for Inbox' },
      },
      required: ['ids'],
    },
  },
  {
    name: 'batch_delete_notes',
    description: 'Move several notes to the trash (restorable with restore_note).',
    inputSchema: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' }, description: 'Array of Note IDs' },
      },
      required: ['ids'],
    },
  },
  {
    name: 'toggle_pin',
    description: 'Toggle the pin status of a note.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Note ID' } },
      required: ['id'],
    },
  },
  {
    name: 'toggle_archive',
    description: 'Toggle the archive status of a note.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Note ID' } },
      required: ['id'],
    },
  },
  {
    name: 'export_notes',
    description: 'Export all notes, notebooks, and labels as JSON.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'import_notes',
    description:
      'Import notes, notebooks, and labels from a previous export. Duplicates are skipped.',
    inputSchema: {
      type: 'object',
      properties: {
        data: {
          type: 'object',
          description: 'Export JSON (from export_notes)',
          properties: {
            version: { type: 'string' },
            data: {
              type: 'object',
              properties: {
                notes: { type: 'array' },
                labels: { type: 'array' },
                notebooks: { type: 'array' },
              },
            },
          },
        },
      },
      required: ['data'],
    },
  },

  // ═══ NOTEBOOKS ═══
  {
    name: 'create_notebook',
    description: 'Create a notebook with a name, icon, and color.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Notebook name' },
        icon: { type: 'string', description: 'Icon (emoji)', default: '📁' },
        color: { type: 'string', description: 'Hex color', default: '#3B82F6' },
        order: { type: 'number', description: 'Sort position (auto if omitted)' },
        parentId: { type: 'string', description: 'Parent notebook ID for sub-notebooks' },
      },
      required: ['name'],
    },
  },
  {
    name: 'get_notebooks',
    description: 'List all notebooks with label and note counts.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_notebook',
    description: 'Get a notebook by ID including its notes.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Notebook ID' } },
      required: ['id'],
    },
  },
  {
    name: 'update_notebook',
    description: 'Update a notebook name, icon, color, or order.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Notebook ID' },
        name: { type: 'string' },
        icon: { type: 'string' },
        color: { type: 'string' },
        order: { type: 'number' },
        parentId: {
          type: 'string',
          description: 'Parent notebook ID (set to null to move to root)',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete_notebook',
    description: 'Delete a notebook. Notes inside are moved to Inbox.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Notebook ID' } },
      required: ['id'],
    },
  },
  {
    name: 'reorder_notebooks',
    description: 'Set the order of all notebooks by passing their IDs in sequence.',
    inputSchema: {
      type: 'object',
      properties: {
        notebookIds: {
          type: 'array',
          description: 'Notebook IDs in desired order',
          items: { type: 'string' },
        },
      },
      required: ['notebookIds'],
    },
  },
  {
    name: 'get_notebook_hierarchy',
    description: 'Get a nested tree structure of all notebooks (parents and children).',
    inputSchema: { type: 'object', properties: {} },
  },

  // ═══ TRASH ═══
  {
    name: 'trash_note',
    description: 'Move a note to trash (soft delete). Can be restored later.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Note ID' } },
      required: ['id'],
    },
  },
  {
    name: 'restore_note',
    description: 'Restore a trashed note back to the active notes list.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Note ID' } },
      required: ['id'],
    },
  },
  {
    name: 'get_trash',
    description: 'List all notes currently in trash.',
    inputSchema: { type: 'object', properties: {} },
  },

  // ═══ ADVANCED NOTE OPERATIONS ═══
  {
    name: 'append_to_note',
    description:
      'Append text to the end of an existing note without replacing its current content. Pass `expectedRevision` (from your last read) to be refused instead of racing a user edit.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Note ID' },
        expectedRevision: {
          type: 'string',
          description:
            'The `revision` (ISO date) returned when you last read this note. The write is refused if the note changed since.',
        },
        content: { type: 'string', description: 'Content to append' },
      },
      required: ['id', 'content'],
    },
  },
  {
    name: 'find_and_update_note',
    description:
      'Find a note by searching its title/content, then append, prepend, or replace information. Use when you need to update a note found by keyword (e.g. "find the note about bugs and add this info"). Pass `expectedRevision` (the `revision` of that note from search_notes/get_note) to be refused instead of overwriting a user edit.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query to find the note' },
        newContent: { type: 'string', description: 'Content to add to the note' },
        expectedRevision: {
          type: 'string',
          description:
            'The `revision` (ISO date) of the note from your last read. The write is refused if the note changed since.',
        },
        operation: {
          type: 'string',
          enum: ['append', 'prepend', 'replace'],
          description: 'append: add to end, prepend: add to start, replace: overwrite',
          default: 'append',
        },
      },
      required: ['query', 'newContent'],
    },
  },

  // ═══ LABELS ═══
  {
    name: 'create_label',
    description: 'Create a label inside a notebook.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Label name' },
        color: { type: 'string', description: `Color: ${LABEL_COLORS}` },
        notebookId: { type: 'string', description: 'Parent notebook ID' },
      },
      required: ['name', 'notebookId'],
    },
  },
  {
    name: 'get_labels',
    description: 'List labels, optionally filtered by notebook.',
    inputSchema: {
      type: 'object',
      properties: {
        notebookId: { type: 'string', description: 'Filter by notebook' },
      },
    },
  },
  {
    name: 'update_label',
    description: 'Update a label name or color.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Label ID' },
        name: { type: 'string' },
        color: { type: 'string' },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete_label',
    description: 'Delete a label.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Label ID' } },
      required: ['id'],
    },
  },

  // ═══ REMINDERS ═══
  {
    name: 'get_due_reminders',
    description: 'Get notes with due reminders. Designed for cron/automation.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_upcoming_reminders',
    description: 'Get notes with reminders due in the next N hours (default 24).',
    inputSchema: {
      type: 'object',
      properties: {
        hours: { type: 'number', description: 'Number of hours ahead to look', default: 24 },
        includeDone: {
          type: 'boolean',
          description: 'Include already-done reminders',
          default: false,
        },
        limit: { type: 'number', description: 'Max results', default: 100 },
      },
    },
  },
  {
    name: 'update_reminder',
    description: 'Set, update, or clear a reminder on a note.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Note ID' },
        reminder: {
          type: 'string',
          description: 'ISO 8601 datetime, or null to clear',
          nullable: true,
        },
        isReminderDone: { type: 'boolean' },
        reminderRecurrence: {
          type: 'string',
          description: 'daily, weekly, monthly, yearly',
          nullable: true,
        },
        reminderLocation: { type: 'string', nullable: true },
      },
      required: ['id'],
    },
  },

  // ═══ SEMANTIC / AI ═══
  {
    name: 'find_similar_notes',
    description:
      'Find notes semantically similar to a given note using its vector embedding. Requires the note to have an embedding.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Source note ID' },
        limit: { type: 'number', description: 'Max results', default: 10 },
        threshold: { type: 'number', description: 'Minimum cosine similarity (0-1)', default: 0.7 },
      },
      required: ['id'],
    },
  },
  {
    name: 'get_memory_echo_insights',
    description: 'List Memory Echo insights: AI-discovered connections between notes.',
    inputSchema: {
      type: 'object',
      properties: {
        includeViewed: {
          type: 'boolean',
          description: 'Include already viewed insights',
          default: false,
        },
        includeDismissed: {
          type: 'boolean',
          description: 'Include dismissed insights',
          default: false,
        },
        limit: { type: 'number', description: 'Max results', default: 20 },
      },
    },
  },
  {
    name: 'dismiss_memory_echo_insight',
    description: 'Mark a Memory Echo insight as viewed or dismissed.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Insight ID' },
        viewed: { type: 'boolean', description: 'Mark as viewed', default: true },
        dismissed: { type: 'boolean', description: 'Mark as dismissed', default: true },
      },
      required: ['id'],
    },
  },

  // ═══ FILTERS & STATISTICS ═══
  {
    name: 'get_notes_by_label',
    description: 'List notes that have a specific label/tag.',
    inputSchema: {
      type: 'object',
      properties: {
        label: { type: 'string', description: 'Label text to match' },
        notebookId: { type: 'string', description: 'Filter by notebook', nullable: true },
        includeArchived: { type: 'boolean', default: false },
        limit: { type: 'number', description: 'Max results', default: 100 },
      },
      required: ['label'],
    },
  },
  {
    name: 'get_note_statistics',
    description: 'Get statistics about notes, notebooks, labels, reminders, and trash.',
    inputSchema: {
      type: 'object',
      properties: {
        includeArchived: {
          type: 'boolean',
          description: 'Include archived notes in counts',
          default: false,
        },
        includeTrashed: {
          type: 'boolean',
          description: 'Include trashed notes in counts',
          default: false,
        },
      },
    },
  },
]

// ─── Tool annotations (MCP 2025-03-26): lets clients auto-approve reads and confirm risky writes ───
const READ_ONLY_TOOLS = new Set([
  'get_notes',
  'get_note',
  'search_notes',
  'export_notes',
  'get_notebooks',
  'get_notebook',
  'get_notebook_hierarchy',
  'get_trash',
  'get_labels',
  'get_upcoming_reminders',
  'find_similar_notes',
  'get_memory_echo_insights',
  'get_notes_by_label',
  'get_note_statistics',
])
// Removes or overwrites something that no other tool can bring back.
const DESTRUCTIVE_TOOLS = new Set([
  'delete_notebook',
  'delete_label',
  'update_note',
  'find_and_update_note',
  'update_notebook',
  'update_label',
])
// Calling twice with the same arguments leaves the same state.
const IDEMPOTENT_TOOLS = new Set([
  'delete_note',
  'batch_delete_notes',
  'trash_note',
  'restore_note',
  'move_note',
  'batch_move_notes',
  'update_note',
  'update_notebook',
  'update_label',
  'update_reminder',
  'delete_notebook',
  'delete_label',
  'reorder_notebooks',
  'dismiss_memory_echo_insight',
])
for (const tool of toolDefinitions) {
  tool.annotations = READ_ONLY_TOOLS.has(tool.name)
    ? { readOnlyHint: true, openWorldHint: false }
    : {
        readOnlyHint: false,
        destructiveHint: DESTRUCTIVE_TOOLS.has(tool.name),
        idempotentHint: IDEMPOTENT_TOOLS.has(tool.name),
        openWorldHint: false,
      }
}
const TOOL_NAMES = new Set(toolDefinitions.map((t) => t.name))

/** Tool failure the agent can read and act on (MCP: tool errors are results with isError). */
function toolError(message) {
  return { content: [{ type: 'text', text: message }], isError: true }
}

/** Turns any exception from a tool into a short, actionable message (no Prisma internals). */
export function describeToolError(error) {
  if (error instanceof McpError) {
    return String(error.message || 'Tool error').replace(/^MCP error -?\d+:\s*/, '')
  }
  const code = error?.code
  if (code === 'P2025')
    return 'Not found: the note, notebook or label does not exist, is in the trash, or is not yours. Check the id with get_notes, search_notes or get_trash.'
  if (code === 'P2002')
    return 'Already exists: an item with this name is already there. Pick another name or reuse the existing one.'
  if (code === 'P2003')
    return 'Invalid reference: a linked id (notebook, label, parent) does not exist.'
  if (code === 'P2023' || code === 'P2007')
    return 'Invalid id or value format. Ids come from get_notes, search_notes or get_notebooks.'
  console.error('[TOOL] Unexpected error:', error)
  return 'Internal error while running the tool. Try again in a moment; the details are in the server logs.'
}

function formatValidationErrors(toolName, errors = []) {
  const lines = errors
    .slice(0, 5)
    .map((e) => (e.field ? `- ${e.field}: ${e.message}` : `- ${e.message}`))
  return `Invalid arguments for ${toolName}:\n${lines.join('\n')}\nCheck the tool's input schema (tools/list) and call it again.`
}

// ─── Tool Handlers ──────────────────────────────────────────────────────────

export function registerTools(server, prisma) {
  const getResolvedUserId = () => {
    const store = requestContext.getStore()
    return store?.userId || null
  }

  const noteWhere = (resolvedUserId, extra = {}) => ({
    trashedAt: null,
    userId: resolvedUserId,
    ...extra,
  })

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools: toolDefinitions }
  })

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name } = request.params
    if (!TOOL_NAMES.has(name)) {
      throw new McpError(
        ErrorCode.MethodNotFound,
        `Unknown tool: ${name}. Call tools/list to see the available tools.`,
      )
    }
    const validation = validateAndSanitize(name, request.params.arguments ?? {})
    if (!validation.success) return toolError(formatValidationErrors(name, validation.errors))
    const args = validation.data
    const uid = getResolvedUserId()
    // Labels belong to the user directly or through their notebook.
    const assertOwnedLabel = async (labelId) => {
      const owned = await prisma.label.findFirst({
        where: { id: labelId, OR: [{ userId: uid }, { notebook: { userId: uid } }] },
        select: { id: true },
      })
      if (!owned) throw new McpError(ErrorCode.InvalidRequest, 'Label not found')
    }
    const assertOwnedNotebook = async (notebookId) => {
      if (!notebookId) return
      const owned = await prisma.notebook.findFirst({
        where: { id: notebookId, userId: uid },
        select: { id: true },
      })
      if (!owned) throw new McpError(ErrorCode.InvalidRequest, 'Notebook not found')
    }
    // Mirrors syncNoteLabels in memento-note: Note.labels JSON + Label rows + labelRelations.
    const syncNoteLabels = async (noteId, labelNames, notebookId) => {
      const seen = new Set()
      const names = (Array.isArray(labelNames) ? labelNames : [])
        .map((n) => (typeof n === 'string' ? n.trim() : ''))
        .filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()))
      let labelIds = []
      if (names.length > 0) {
        const scope = notebookId ?? null
        const existing = await prisma.label.findMany({
          where: { userId: uid, notebookId: scope, name: { in: names, mode: 'insensitive' } },
          select: { name: true },
        })
        const existingLower = new Set(existing.map((l) => l.name.toLowerCase()))
        const toCreate = names.filter((n) => !existingLower.has(n.toLowerCase()))
        if (toCreate.length > 0) {
          await prisma.label.createMany({
            data: toCreate.map((name) => ({
              userId: uid,
              name,
              color: hashLabelColor(name),
              notebookId: scope,
            })),
            skipDuplicates: true,
          })
        }
        const rows = await prisma.label.findMany({
          where: { userId: uid, notebookId: scope, name: { in: names, mode: 'insensitive' } },
          select: { id: true },
        })
        labelIds = rows.map((l) => l.id)
      }
      return prisma.note.update({
        where: { id: noteId, userId: uid },
        data: {
          labels: names.length > 0 ? JSON.stringify(names) : null,
          labelRelations: { set: labelIds.map((id) => ({ id })) },
        },
      })
    }
    // ─── Optimistic concurrency (revision = Note.contentUpdatedAt) ───
    const parseExpectedRevision = (value) => {
      if (value === undefined || value === null) return null
      const date = typeof value === 'string' && value.trim() ? new Date(value) : null
      if (!date || Number.isNaN(date.getTime())) {
        throw new McpError(
          ErrorCode.InvalidParams,
          'Invalid expectedRevision: pass the `revision` string (ISO 8601 date) returned by get_note, get_notes or search_notes.',
        )
      }
      return date
    }
    const conflictError = (currentRevision) =>
      new McpError(
        ErrorCode.InvalidRequest,
        `Conflict: the note changed since you read it (current revision ${toRevision(currentRevision)}). Read it again with get_note and re-apply your change.`,
      )
    // Same fields as createNoteHistorySnapshot in memento-note/lib/note-history.ts.
    const HISTORY_SELECT = {
      id: true,
      userId: true,
      title: true,
      content: true,
      color: true,
      isPinned: true,
      isArchived: true,
      type: true,
      checkItems: true,
      labels: true,
      images: true,
      links: true,
      isMarkdown: true,
      size: true,
      notebookId: true,
      contentUpdatedAt: true,
      historyEnabled: true,
    }
    // Safety net: keep the version an agent is about to replace. Never blocks the write.
    const snapshotPreviousVersion = async (previous, reason) => {
      try {
        if (previous.historyEnabled === false) return // the user turned history off for this note
        await prisma.$transaction(async (tx) => {
          const last = await tx.noteHistory.findFirst({
            where: { noteId: previous.id },
            orderBy: { version: 'desc' },
            select: { version: true },
          })
          await tx.noteHistory.create({
            data: {
              noteId: previous.id,
              userId: uid,
              version: (last?.version ?? 0) + 1,
              reason,
              title: previous.title,
              content: previous.content,
              color: previous.color,
              isPinned: previous.isPinned,
              isArchived: previous.isArchived,
              type: previous.type,
              checkItems: previous.checkItems,
              labels: previous.labels,
              images: previous.images,
              links: previous.links,
              isMarkdown: previous.isMarkdown,
              size: previous.size,
              notebookId: previous.notebookId,
            },
          })
        })
      } catch (err) {
        console.error(`[HISTORY] Failed to snapshot note ${previous.id} before ${reason}:`, err)
      }
    }
    // Reads the note, refuses a stale expectedRevision, writes (atomically conditional on the
    // revision when one is given), then snapshots the previous version if content/title/checkItems changed.
    const guardedNoteWrite = async ({ id, expectedRevision, buildData, reason }) => {
      const expected = parseExpectedRevision(expectedRevision)
      const where = { id, userId: uid, trashedAt: null }
      const existing = await prisma.note.findFirst({ where, select: HISTORY_SELECT })
      if (!existing) throw new McpError(ErrorCode.InvalidRequest, 'Note not found')
      if (expected && existing.contentUpdatedAt.getTime() !== expected.getTime()) {
        throw conflictError(existing.contentUpdatedAt)
      }

      const data = buildData(existing)
      let note
      if (expected) {
        const { count } = await prisma.note.updateMany({
          where: { ...where, contentUpdatedAt: expected },
          data,
        })
        if (count === 0) {
          const current = await prisma.note.findFirst({ where, select: { contentUpdatedAt: true } })
          if (!current) throw new McpError(ErrorCode.InvalidRequest, 'Note not found')
          throw conflictError(current.contentUpdatedAt)
        }
        note = await prisma.note.findFirst({ where })
        if (!note) throw new McpError(ErrorCode.InvalidRequest, 'Note not found')
      } else {
        note = await prisma.note.update({ where, data })
      }

      if (['content', 'title', 'checkItems'].some((f) => f in data && data[f] !== existing[f])) {
        await snapshotPreviousVersion(existing, reason)
      }
      return note
    }
    if (!uid) {
      return mcpErrorContent(McpErrors.AUTH_FAILED.code, {
        detail: 'Authentication required: missing user context',
      })
    }

    try {
      switch (name) {
        // ═══ NOTES ═══
        case 'create_note': {
          const data = {
            title: args.title || null,
            content: args.content,
            color: args.color || 'default',
            type: args.type || 'richtext',
            checkItems: toJsonField(args.checkItems),
            labels: null, // set by syncNoteLabels below
            isPinned: args.isPinned || false,
            isArchived: args.isArchived || false,
            images: toJsonField(args.images),
            links: toJsonField(args.links),
            reminder: args.reminder ? new Date(args.reminder) : null,
            isReminderDone: args.isReminderDone || false,
            reminderRecurrence: args.reminderRecurrence || null,
            reminderLocation: args.reminderLocation || null,
            isMarkdown: args.isMarkdown || false,
            size: args.size || 'small',
            notebookId: args.notebookId || null,
            userId: uid,
          }

          await assertOwnedNotebook(data.notebookId)
          let note = await prisma.note.create({ data })
          if (Array.isArray(args.labels) && args.labels.length > 0) {
            note = await syncNoteLabels(note.id, args.labels, note.notebookId)
          }
          return textResult(parseNote(note))
        }

        case 'get_notes': {
          const extra = {}
          if (!args?.includeArchived) extra.isArchived = false
          if (args?.search) {
            extra.OR = [
              { title: { contains: args.search } },
              { content: { contains: args.search } },
            ]
          }
          if (args?.notebookId) {
            extra.notebookId = args.notebookId === 'inbox' ? null : args.notebookId
          }

          const limit = Math.min(args?.limit || DEFAULT_NOTES_LIMIT, MAX_NOTES_LIMIT)
          const notes = await prisma.note.findMany({
            where: noteWhere(uid, extra),
            orderBy: [{ isPinned: 'desc' }, { order: 'asc' }, { updatedAt: 'desc' }],
            take: limit,
          })

          const parsed = args?.fullDetails ? notes.map(parseNote) : notes.map(parseNoteLightweight)
          return textResult(parsed)
        }

        case 'get_note': {
          const note = await prisma.note.findUnique({
            where: { id: args.id, userId: uid, trashedAt: null },
          })
          if (!note) throw new McpError(ErrorCode.InvalidRequest, 'Note not found')
          return textResult(parseNote(note))
        }

        case 'update_note': {
          const d = {}
          const simpleFields = [
            'title',
            'color',
            'type',
            'isPinned',
            'isArchived',
            'isMarkdown',
            'size',
            'notebookId',
            'isReminderDone',
            'reminderRecurrence',
            'reminderLocation',
          ]
          for (const f of simpleFields) {
            if (f in args) d[f] = args[f]
          }
          if ('notebookId' in args) await assertOwnedNotebook(args.notebookId)
          if ('content' in args) d.content = args.content
          if ('checkItems' in args) d.checkItems = toJsonField(args.checkItems)
          if ('images' in args) d.images = toJsonField(args.images)
          if ('links' in args) d.links = toJsonField(args.links)
          if ('reminder' in args) d.reminder = args.reminder ? new Date(args.reminder) : null
          d.updatedAt = new Date()
          // Lets the web editor detect this change instead of overwriting it.
          if ('content' in args || 'title' in args || 'checkItems' in args)
            d.contentUpdatedAt = d.updatedAt

          let note = await guardedNoteWrite({
            id: args.id,
            expectedRevision: args.expectedRevision,
            buildData: () => d,
            reason: 'mcp:update_note',
          })
          if ('labels' in args) note = await syncNoteLabels(note.id, args.labels, note.notebookId)
          return textResult(parseNote(note))
        }

        case 'delete_note': {
          // Never a hard delete through MCP: an agent's mistake must stay recoverable.
          const { count } = await prisma.note.updateMany({
            where: { id: args.id, userId: uid, trashedAt: null },
            data: { trashedAt: new Date() },
          })
          if (count === 0)
            throw new McpError(
              ErrorCode.InvalidRequest,
              'Note not found (or already in the trash). Check the id with get_notes or get_trash.',
            )
          return textResult({
            success: true,
            id: args.id,
            trashed: true,
            restoreWith: 'restore_note',
          })
        }

        case 'search_notes': {
          const query = String(args.query || '').trim()
          const terms = searchTerms(query)
          if (terms.length === 0) return textResult([])

          const params = [uid, `%${query.toLowerCase()}%`]
          const notebookClause = args.notebookId
            ? `AND "notebookId" = $${params.push(args.notebookId)}`
            : ''
          const archivedClause = args.includeArchived ? '' : 'AND "isArchived" = false'
          const tsParam = `$${params.length + 1}`
          const run = (tsquery) =>
            prisma.$queryRawUnsafe(
              `SELECT id, title, content, color, type, "isPinned", "isArchived",
                      "isMarkdown", size, "createdAt", "updatedAt", "contentUpdatedAt", "notebookId",
                      images, labels, "checkItems", reminder, "isReminderDone"
               FROM "Note"
               WHERE ("tsv" @@ to_tsquery('simple', memento_unaccent(${tsParam})) OR lower(coalesce(labels, '')) LIKE $2)
                 AND "trashedAt" IS NULL
                 AND "userId" = $1
                 ${archivedClause}
                 ${notebookClause}
               ORDER BY ts_rank("tsv", to_tsquery('simple', memento_unaccent(${tsParam}))) DESC, "updatedAt" DESC
               LIMIT ${DEFAULT_SEARCH_LIMIT}`,
              ...params,
              tsquery,
            )

          // Every word first; if nothing has them all, any of them, best ranked first.
          let rows = await run(terms.join(' & '))
          if (rows.length === 0 && terms.length > 1) rows = await run(terms.join(' | '))
          return textResult(rows.map(parseNoteLightweight))
        }

        case 'move_note': {
          const targetId = args.notebookId || null
          await assertOwnedNotebook(targetId)

          const [note, notebook] = await Promise.all([
            prisma.note.update({
              where: { id: args.id, userId: uid, trashedAt: null },
              data: { notebookId: targetId, updatedAt: new Date() },
            }),
            targetId
              ? prisma.notebook.findFirst({
                  where: { id: targetId, userId: uid },
                  select: { name: true },
                })
              : Promise.resolve(null),
          ])

          return textResult({
            success: true,
            id: note.id,
            notebookId: note.notebookId,
            notebookName: notebook?.name || 'Inbox',
          })
        }

        case 'batch_move_notes': {
          const targetId = args.notebookId || null
          await assertOwnedNotebook(targetId)
          const ids = args.ids || []

          await prisma.note.updateMany({
            where: { id: { in: ids }, userId: uid, trashedAt: null },
            data: { notebookId: targetId, updatedAt: new Date() },
          })

          return textResult({ success: true, count: ids.length, notebookId: targetId })
        }

        case 'batch_delete_notes': {
          const ids = args.ids || []
          const { count } = await prisma.note.updateMany({
            where: { id: { in: ids }, userId: uid, trashedAt: null },
            data: { trashedAt: new Date() },
          })
          return textResult({
            success: true,
            trashed: count,
            notFound: ids.length - count,
            restoreWith: 'restore_note',
          })
        }

        case 'toggle_pin': {
          const note = await prisma.note.findUnique({
            where: { id: args.id, userId: uid, trashedAt: null },
          })
          if (!note) throw new McpError(ErrorCode.InvalidRequest, 'Note not found')
          const updated = await prisma.note.update({
            where: { id: args.id },
            data: { isPinned: !note.isPinned },
          })
          return textResult(parseNote(updated))
        }

        case 'toggle_archive': {
          const note = await prisma.note.findUnique({
            where: { id: args.id, userId: uid, trashedAt: null },
          })
          if (!note) throw new McpError(ErrorCode.InvalidRequest, 'Note not found')
          const updated = await prisma.note.update({
            where: { id: args.id },
            data: { isArchived: !note.isArchived },
          })
          return textResult(parseNote(updated))
        }

        case 'export_notes': {
          const nbWhere = { userId: uid }

          const [notes, notebooks, labels] = await Promise.all([
            prisma.note.findMany({
              where: noteWhere(uid),
              orderBy: { updatedAt: 'desc' },
              select: {
                id: true,
                title: true,
                content: true,
                color: true,
                type: true,
                isPinned: true,
                isArchived: true,
                isMarkdown: true,
                size: true,
                labels: true,
                notebookId: true,
                createdAt: true,
                updatedAt: true,
              },
            }),
            prisma.notebook.findMany({
              where: nbWhere,
              include: { _count: { select: { notes: true } } },
              orderBy: { order: 'asc' },
            }),
            prisma.label.findMany({
              where: { OR: [{ userId: uid }, { notebook: { userId: uid } }] },
            }),
          ])

          return textResult({
            version: '2.0',
            exportDate: new Date().toISOString(),
            data: {
              notes: notes.map((n) => ({
                id: n.id,
                title: n.title,
                content: n.content,
                color: n.color,
                type: n.type,
                isPinned: n.isPinned,
                isArchived: n.isArchived,
                isMarkdown: n.isMarkdown,
                size: n.size,
                labels: Array.isArray(parseJsonField(n.labels)) ? parseJsonField(n.labels) : [],
                notebookId: n.notebookId,
                createdAt: n.createdAt,
                updatedAt: n.updatedAt,
              })),
              notebooks: notebooks.map((nb) => ({
                id: nb.id,
                name: nb.name,
                icon: nb.icon,
                color: nb.color,
                noteCount: nb._count.notes,
              })),
              labels: labels.map((l) => ({
                id: l.id,
                name: l.name,
                color: l.color,
                notebookId: l.notebookId,
              })),
            },
          })
        }

        case 'import_notes': {
          const importData = args.data
          let importedNotes = 0,
            importedLabels = 0,
            importedNotebooks = 0

          if (importData.data?.notebooks?.length > 0) {
            const existing = await prisma.notebook.findMany({
              where: { userId: uid },
              select: { name: true },
            })
            const existingNames = new Set(existing.map((nb) => nb.name))

            const toCreate = importData.data.notebooks
              .filter((nb) => !existingNames.has(nb.name))
              .map((nb) => ({
                name: nb.name,
                icon: nb.icon || '📁',
                color: nb.color || '#3B82F6',
                userId: uid,
              }))

            if (toCreate.length > 0) {
              await prisma.notebook.createMany({ data: toCreate, skipDuplicates: true })
              importedNotebooks = toCreate.length
            }
          }

          if (importData.data?.labels?.length > 0) {
            const notebooks = await prisma.notebook.findMany({
              where: { userId: uid },
              select: { id: true },
            })
            const nbIds = new Set(notebooks.map((nb) => nb.id))

            const existing = await prisma.label.findMany({
              where: { notebookId: { in: Array.from(nbIds) } },
              select: { name: true, notebookId: true },
            })
            const existingKeys = new Set(existing.map((l) => `${l.notebookId}:${l.name}`))

            const toCreate = importData.data.labels
              .filter(
                (l) =>
                  l.notebookId &&
                  nbIds.has(l.notebookId) &&
                  !existingKeys.has(`${l.notebookId}:${l.name}`),
              )
              .map((l) => ({ name: l.name, color: l.color, notebookId: l.notebookId }))

            if (toCreate.length > 0) {
              await prisma.label.createMany({ data: toCreate, skipDuplicates: true })
              importedLabels = toCreate.length
            }
          }

          if (importData.data?.notes?.length > 0) {
            const ownedNotebooks = await prisma.notebook.findMany({
              where: { userId: uid },
              select: { id: true },
            })
            const ownedIds = new Set(ownedNotebooks.map((nb) => nb.id))
            const notesData = importData.data.notes.map((note) => ({
              title: note.title,
              content: note.content,
              color: note.color || 'default',
              type: note.type || 'text',
              isPinned: note.isPinned || false,
              isArchived: note.isArchived || false,
              isMarkdown: note.isMarkdown || false,
              size: note.size || 'small',
              labels: toJsonField(note.labels),
              notebookId: note.notebookId && ownedIds.has(note.notebookId) ? note.notebookId : null,
              userId: uid,
            }))

            try {
              const result = await prisma.note.createMany({ data: notesData, skipDuplicates: true })
              importedNotes = result.count
            } catch {
              const results = await Promise.all(
                notesData.map((d) => prisma.note.create({ data: d }).catch(() => null)),
              )
              importedNotes = results.filter((r) => r !== null).length
            }
          }

          return textResult({
            success: true,
            imported: {
              notes: importedNotes,
              labels: importedLabels,
              notebooks: importedNotebooks,
            },
          })
        }

        // ═══ NOTEBOOKS ═══
        case 'create_notebook': {
          const highest = await prisma.notebook.findFirst({
            where: { userId: uid },
            orderBy: { order: 'desc' },
            select: { order: true },
          })
          const nextOrder = args.order !== undefined ? args.order : (highest?.order ?? -1) + 1
          await assertOwnedNotebook(args.parentId)

          const notebook = await prisma.notebook.create({
            data: {
              name: args.name.trim(),
              icon: args.icon || '📁',
              color: args.color || '#3B82F6',
              order: nextOrder,
              parentId: args.parentId || null,
              userId: uid,
            },
            include: { labels: true, _count: { select: { notes: true } } },
          })

          return textResult({ ...notebook, notesCount: notebook._count.notes })
        }

        case 'get_notebooks': {
          const where = { userId: uid, trashedAt: null }
          const notebooks = await prisma.notebook.findMany({
            where,
            include: {
              labels: { orderBy: { name: 'asc' } },
              _count: { select: { notes: true } },
            },
            orderBy: { order: 'asc' },
          })

          return textResult(notebooks.map((nb) => ({ ...nb, notesCount: nb._count.notes })))
        }

        case 'get_notebook': {
          const where = { id: args.id, userId: uid }
          const notebook = await prisma.notebook.findUnique({
            where,
            include: {
              labels: true,
              notes: { where: { trashedAt: null } },
              _count: { select: { notes: true } },
            },
          })
          if (!notebook) throw new McpError(ErrorCode.InvalidRequest, 'Notebook not found')

          return textResult({
            ...notebook,
            notes: notebook.notes.map(parseNoteLightweight),
            notesCount: notebook._count.notes,
          })
        }

        case 'update_notebook': {
          const d = {}
          if ('name' in args) d.name = args.name.trim()
          if ('icon' in args) d.icon = args.icon
          if ('color' in args) d.color = args.color
          if ('order' in args) d.order = args.order
          if ('parentId' in args) {
            if (args.parentId === args.id)
              throw new McpError(ErrorCode.InvalidRequest, 'A notebook cannot be its own parent')
            await assertOwnedNotebook(args.parentId)
            d.parentId = args.parentId || null
          }

          const where = { id: args.id, userId: uid }
          const notebook = await prisma.notebook.update({
            where,
            data: d,
            include: { labels: true, _count: { select: { notes: true } } },
          })

          return textResult({ ...notebook, notesCount: notebook._count.notes })
        }

        case 'delete_notebook': {
          await prisma.$transaction([
            prisma.note.updateMany({
              where: { notebookId: args.id, userId: uid },
              data: { notebookId: null },
            }),
            prisma.notebook.delete({
              where: { id: args.id, userId: uid },
            }),
          ])

          return textResult({ success: true, message: 'Notebook deleted, notes moved to Inbox' })
        }

        case 'reorder_notebooks': {
          const ids = args.notebookIds
          const where = { id: { in: ids }, userId: uid }

          const existing = await prisma.notebook.findMany({ where, select: { id: true } })
          const existingIds = new Set(existing.map((nb) => nb.id))
          const missing = ids.filter((id) => !existingIds.has(id))

          if (missing.length > 0) {
            throw new McpError(
              ErrorCode.InvalidRequest,
              `Notebooks not found: ${missing.join(', ')}`,
            )
          }

          await prisma.$transaction(
            ids.map((id, index) =>
              prisma.notebook.update({ where: { id }, data: { order: index } }),
            ),
          )
          return textResult({ success: true })
        }

        case 'get_notebook_hierarchy': {
          const where = { userId: uid, trashedAt: null }
          const notebooks = await prisma.notebook.findMany({
            where,
            include: {
              _count: { select: { notes: true } },
            },
            orderBy: { order: 'asc' },
          })

          // Build tree
          const nbMap = new Map()
          notebooks.forEach((nb) =>
            nbMap.set(nb.id, { ...nb, notesCount: nb._count.notes, children: [] }),
          )

          const root = []
          nbMap.forEach((nb) => {
            if (nb.parentId && nbMap.has(nb.parentId)) {
              nbMap.get(nb.parentId).children.push(nb)
            } else {
              root.push(nb)
            }
          })

          return textResult(root)
        }

        // ═══ LABELS ═══
        case 'create_label': {
          const ownedNotebook = await prisma.notebook.findFirst({
            where: { id: args.notebookId, userId: uid },
            select: { id: true },
          })
          if (!ownedNotebook) throw new McpError(ErrorCode.InvalidRequest, 'Notebook not found')
          const existing = await prisma.label.findFirst({
            where: { name: args.name.trim(), notebookId: args.notebookId },
          })
          if (existing)
            throw new McpError(ErrorCode.InvalidRequest, 'Label already exists in this notebook')

          const label = await prisma.label.create({
            data: {
              name: args.name.trim(),
              color: args.color || LABEL_COLORS[Math.floor(Math.random() * LABEL_COLORS.length)],
              notebookId: args.notebookId,
              userId: uid,
            },
          })
          return textResult(label)
        }

        case 'get_labels': {
          const where = {}
          if (args?.notebookId) where.notebookId = args.notebookId

          const labels = await prisma.label.findMany({
            where,
            include: { notebook: { select: { id: true, name: true, userId: true } } },
            orderBy: { name: 'asc' },
          })

          const filtered = labels.filter((l) => l.notebook?.userId === uid)
          return textResult(filtered)
        }

        case 'update_label': {
          await assertOwnedLabel(args.id)
          const d = {}
          if ('name' in args) d.name = args.name.trim()
          if ('color' in args) d.color = args.color

          const label = await prisma.label.update({ where: { id: args.id }, data: d })
          return textResult(label)
        }

        case 'delete_label': {
          await assertOwnedLabel(args.id)
          await prisma.label.delete({ where: { id: args.id } })
          return textResult({ success: true })
        }

        // ═══ REMINDERS ═══
        case 'get_due_reminders': {
          const where = noteWhere(uid, {
            reminder: { not: null, lte: new Date() },
            isReminderDone: false,
            isArchived: false,
          })

          const reminders = await prisma.note.findMany({
            where,
            select: { id: true, title: true, content: true, reminder: true },
            orderBy: { reminder: 'asc' },
          })

          if (reminders.length > 0) {
            await prisma.note.updateMany({
              where: { id: { in: reminders.map((r) => r.id) } },
              data: { isReminderDone: true },
            })
          }

          return textResult({ count: reminders.length, reminders })
        }

        case 'get_upcoming_reminders': {
          const now = new Date()
          const horizon = new Date(now.getTime() + (args.hours || 24) * 60 * 60 * 1000)
          const extra = {
            reminder: { not: null, gte: now, lte: horizon },
            isArchived: false,
          }
          if (!args.includeDone) extra.isReminderDone = false

          const reminders = await prisma.note.findMany({
            where: noteWhere(uid, extra),
            select: {
              id: true,
              title: true,
              content: true,
              reminder: true,
              isReminderDone: true,
              notebookId: true,
            },
            orderBy: { reminder: 'asc' },
            take: args.limit || 100,
          })

          return textResult({ count: reminders.length, horizon, reminders })
        }

        case 'update_reminder': {
          const d = { updatedAt: new Date() }
          if ('reminder' in args) d.reminder = args.reminder ? new Date(args.reminder) : null
          if ('isReminderDone' in args) d.isReminderDone = args.isReminderDone
          if ('reminderRecurrence' in args) d.reminderRecurrence = args.reminderRecurrence || null
          if ('reminderLocation' in args) d.reminderLocation = args.reminderLocation || null

          const note = await prisma.note.update({
            where: { id: args.id, userId: uid, trashedAt: null },
            data: d,
          })
          return textResult(parseNote(note))
        }

        // ═══ SEMANTIC / AI ═══
        case 'find_similar_notes': {
          const source = await prisma.note.findUnique({
            where: { id: args.id, userId: uid, trashedAt: null },
            select: { id: true, title: true },
          })
          if (!source) throw new McpError(ErrorCode.InvalidRequest, 'Note not found')

          // The vector column is `Unsupported` for Prisma: compare it in SQL, never select it.
          const [hasEmbedding] = await prisma.$queryRawUnsafe(
            `SELECT 1 AS ok FROM "NoteEmbedding" WHERE "noteId" = $1 AND "embedding" IS NOT NULL LIMIT 1`,
            args.id,
          )
          if (!hasEmbedding) {
            throw new McpError(
              ErrorCode.InvalidRequest,
              'This note is not indexed for similarity yet (the Memento app indexes it once AI features are allowed and the note is saved). Use search_notes with its key words instead.',
            )
          }

          const limit = Math.min(args.limit || 10, 50)
          const threshold = args.threshold ?? 0.7

          const rows = await prisma.$queryRawUnsafe(
            `WITH src AS (SELECT "embedding" FROM "NoteEmbedding" WHERE "noteId" = $1)
             SELECT n.id, n.title, n.content, n.color, n.type, n."isPinned", n."isArchived",
                    n."notebookId", n."createdAt", n."updatedAt", n."contentUpdatedAt",
                    1 - (e."embedding" <=> src."embedding") AS similarity
             FROM src, "Note" n
             INNER JOIN "NoteEmbedding" e ON e."noteId" = n.id
             WHERE n."trashedAt" IS NULL
               AND n."isArchived" = false
               AND n."userId" = $2
               AND n.id != $1
               AND e."embedding" IS NOT NULL
               AND 1 - (e."embedding" <=> src."embedding") >= $3
             ORDER BY e."embedding" <=> src."embedding" ASC
             LIMIT $4`,
            args.id,
            uid,
            threshold,
            limit,
          )

          return textResult({
            noteId: args.id,
            sourceTitle: source.title || 'Untitled',
            count: rows.length,
            results: rows.map((r) => ({
              ...parseNoteLightweight(r),
              similarity: Number(r.similarity),
            })),
          })
        }

        case 'get_memory_echo_insights': {
          const where = { userId: uid }
          if (!args.includeViewed) where.viewed = false
          if (!args.includeDismissed) where.dismissed = false

          const insights = await prisma.memoryEchoInsight.findMany({
            where,
            orderBy: { similarityScore: 'desc' },
            take: Math.min(args.limit || 20, 100),
            include: {
              note1: { select: { id: true, title: true } },
              note2: { select: { id: true, title: true } },
            },
          })

          return textResult({
            count: insights.length,
            insights: insights.map((i) => ({
              id: i.id,
              insight: i.insight,
              similarityScore: i.similarityScore,
              insightDate: i.insightDate,
              viewed: i.viewed,
              dismissed: i.dismissed,
              note1: i.note1,
              note2: i.note2,
            })),
          })
        }

        case 'dismiss_memory_echo_insight': {
          const d = {}
          if ('viewed' in args) d.viewed = args.viewed
          if ('dismissed' in args) d.dismissed = args.dismissed

          const insight = await prisma.memoryEchoInsight.update({
            where: { id: args.id, userId: uid },
            data: d,
          })
          return textResult({
            success: true,
            id: insight.id,
            viewed: insight.viewed,
            dismissed: insight.dismissed,
          })
        }

        // ═══ FILTERS & STATISTICS ═══
        case 'get_notes_by_label': {
          const label = args.label.trim()
          const extra = {}
          if (!args.includeArchived) extra.isArchived = false
          if (args.notebookId) {
            extra.notebookId = args.notebookId === 'inbox' ? null : args.notebookId
          }

          // Labels are stored as a JSON string like ["tag1","tag2"].
          const notes = await prisma.note.findMany({
            where: {
              ...noteWhere(uid, extra),
              labels: { contains: label },
            },
            orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
            take: Math.min(args.limit || 100, MAX_NOTES_LIMIT),
          })

          return textResult({ label, count: notes.length, notes: notes.map(parseNoteLightweight) })
        }

        case 'get_note_statistics': {
          const baseWhere = { userId: uid }
          const activeWhere = { ...baseWhere, trashedAt: null }

          const [
            totalNotes,
            archivedNotes,
            trashedNotes,
            notebookCount,
            labelCount,
            notesWithReminders,
            notesWithImages,
            notesWithCheckItems,
            notesByType,
            notesByColor,
          ] = await Promise.all([
            prisma.note.count({ where: activeWhere }),
            prisma.note.count({ where: { ...activeWhere, isArchived: true } }),
            prisma.note.count({ where: { ...baseWhere, trashedAt: { not: null } } }),
            prisma.notebook.count({ where: { userId: uid } }),
            prisma.label.count({ where: { notebook: { userId: uid } } }),
            prisma.note.count({ where: { ...activeWhere, reminder: { not: null } } }),
            prisma.note.count({ where: { ...activeWhere, images: { not: null } } }),
            prisma.note.count({ where: { ...activeWhere, checkItems: { not: null } } }),
            prisma.note.groupBy({ by: ['type'], where: activeWhere, _count: { type: true } }),
            prisma.note.groupBy({ by: ['color'], where: activeWhere, _count: { color: true } }),
          ])

          return textResult({
            totalNotes,
            archivedNotes,
            trashedNotes,
            activeNotes: totalNotes - archivedNotes,
            notebookCount,
            labelCount,
            notesWithReminders,
            notesWithImages,
            notesWithCheckItems,
            byType: notesByType.map((t) => ({ type: t.type, count: t._count.type })),
            byColor: notesByColor.map((c) => ({ color: c.color, count: c._count.color })),
          })
        }

        // ═══ TRASH ═══
        case 'trash_note': {
          const note = await prisma.note.update({
            where: { id: args.id, userId: uid },
            data: { trashedAt: new Date() },
          })
          return textResult({ success: true, id: note.id, trashedAt: note.trashedAt })
        }

        case 'restore_note': {
          const note = await prisma.note.findUnique({
            where: { id: args.id, userId: uid },
          })
          if (!note) throw new McpError(ErrorCode.InvalidRequest, 'Note not found')
          if (!note.trashedAt)
            return textResult({ success: true, message: 'Note was not in trash' })
          const restored = await prisma.note.update({
            where: { id: args.id },
            data: { trashedAt: null },
          })
          return textResult({ success: true, id: restored.id })
        }

        case 'get_trash': {
          const where = { trashedAt: { not: null }, userId: uid }
          const trashed = await prisma.note.findMany({
            where,
            select: {
              id: true,
              title: true,
              content: true,
              color: true,
              trashedAt: true,
              notebookId: true,
            },
            orderBy: { trashedAt: 'desc' },
          })
          return textResult(
            trashed.map((n) => ({
              ...n,
              content: n.content?.slice(0, 100),
            })),
          )
        }

        // ═══ ADVANCED NOTE OPERATIONS ═══
        case 'append_to_note': {
          const updated = await guardedNoteWrite({
            id: args.id,
            expectedRevision: args.expectedRevision,
            buildData: (existing) => {
              const now = new Date()
              return {
                content: existing.content ? `${existing.content}\n\n${args.content}` : args.content,
                updatedAt: now,
                contentUpdatedAt: now,
              }
            },
            reason: 'mcp:append_to_note',
          })
          return textResult({
            success: true,
            id: updated.id,
            revision: toRevision(updated.contentUpdatedAt),
          })
        }

        case 'find_and_update_note': {
          const query = args.query || ''
          const operation = args.operation || 'append'
          const params = [query]
          let paramIdx = 1

          const userClause = `AND "userId" = $${++paramIdx}`
          params.push(uid)

          const results = await prisma.$queryRawUnsafe(
            `SELECT id, title, content
             FROM "Note"
             WHERE "tsv" @@ plainto_tsquery('simple', memento_unaccent($1))
               AND "trashedAt" IS NULL
               AND "isArchived" = false
               ${userClause}
             ORDER BY ts_rank("tsv", plainto_tsquery('simple', memento_unaccent($1))) DESC
             LIMIT 1`,
            ...params,
          )

          let note = results[0] || null

          if (!note) {
            // Fallback: ILIKE search
            note = await prisma.note.findFirst({
              where: {
                trashedAt: null,
                isArchived: false,
                userId: uid,
                OR: [
                  { title: { contains: query, mode: 'insensitive' } },
                  { content: { contains: query, mode: 'insensitive' } },
                ],
              },
              select: { id: true, title: true, content: true },
            })
          }

          if (!note) {
            throw new McpError(ErrorCode.InvalidRequest, `No note found matching "${query}"`)
          }

          const updated = await guardedNoteWrite({
            id: note.id,
            expectedRevision: args.expectedRevision,
            buildData: (existing) => {
              let updatedContent
              switch (operation) {
                case 'append':
                  updatedContent = existing.content
                    ? `${existing.content}\n\n${args.newContent}`
                    : args.newContent
                  break
                case 'prepend':
                  updatedContent = existing.content
                    ? `${args.newContent}\n\n${existing.content}`
                    : args.newContent
                  break
                case 'replace':
                default:
                  updatedContent = args.newContent
              }
              const now = new Date()
              return { content: updatedContent, updatedAt: now, contentUpdatedAt: now }
            },
            reason: 'mcp:find_and_update_note',
          })

          return textResult({
            success: true,
            noteId: note.id,
            noteTitle: note.title || 'Untitled',
            operation,
            revision: toRevision(updated.contentUpdatedAt),
          })
        }

        default:
          throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`)
      }
    } catch (error) {
      if (error instanceof McpError && error.code === ErrorCode.MethodNotFound) throw error
      return toolError(describeToolError(error))
    }
  })
}
