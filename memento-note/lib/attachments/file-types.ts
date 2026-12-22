/**
 * Attachment file types accepted on notes. Shared by the upload route, the ingestion pipeline and
 * the UI (no Node-only imports here).
 *
 * Validation is done on the file extension AND on the MIME type reported by the browser. Browsers
 * send odd values for some of them (text/csv comes as application/vnd.ms-excel on Windows, Markdown
 * often arrives as an empty type or application/octet-stream), so each kind has a small whitelist.
 * The stored path always uses the canonical extension, never anything taken from the file name.
 */

type AttachmentKind = 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'txt' | 'md' | 'csv'

export const MAX_ATTACHMENT_SIZE = 20 * 1024 * 1024

interface AttachmentTypeInfo {
  extension: string
  /** Canonical MIME type stored in the database and sent when serving the file. */
  mimeType: string
  /** MIME types browsers are known to send for this kind. */
  acceptedMimes: string[]
}

const GENERIC_MIMES = ['', 'application/octet-stream']

export const ATTACHMENT_TYPES: Record<AttachmentKind, AttachmentTypeInfo> = {
  pdf: {
    extension: 'pdf',
    mimeType: 'application/pdf',
    acceptedMimes: ['application/pdf', 'application/x-pdf'],
  },
  docx: {
    extension: 'docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    acceptedMimes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ...GENERIC_MIMES,
      'application/zip',
    ],
  },
  xlsx: {
    extension: 'xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    acceptedMimes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ...GENERIC_MIMES,
      'application/zip',
    ],
  },
  pptx: {
    extension: 'pptx',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    acceptedMimes: [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      ...GENERIC_MIMES,
      'application/zip',
    ],
  },
  txt: {
    extension: 'txt',
    mimeType: 'text/plain',
    acceptedMimes: ['text/plain', ...GENERIC_MIMES],
  },
  md: {
    extension: 'md',
    mimeType: 'text/markdown',
    acceptedMimes: ['text/markdown', 'text/x-markdown', 'text/plain', ...GENERIC_MIMES],
  },
  csv: {
    extension: 'csv',
    mimeType: 'text/csv',
    acceptedMimes: [
      'text/csv',
      'application/csv',
      'application/vnd.ms-excel',
      'text/plain',
      ...GENERIC_MIMES,
    ],
  },
}

const EXTENSION_TO_KIND: Record<string, AttachmentKind> = {
  pdf: 'pdf',
  docx: 'docx',
  xlsx: 'xlsx',
  pptx: 'pptx',
  txt: 'txt',
  md: 'md',
  markdown: 'md',
  csv: 'csv',
}

/** Value for the <input accept="..."> attribute. */
export const ATTACHMENT_ACCEPT = '.pdf,.docx,.xlsx,.pptx,.txt,.md,.markdown,.csv'

function extensionOf(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() || ''
  const dot = base.lastIndexOf('.')
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : ''
}

/** Returns the kind for a file name + MIME type, or null when the pair is not accepted. */
export function resolveAttachmentKind(fileName: string, mimeType: string): AttachmentKind | null {
  const kind = EXTENSION_TO_KIND[extensionOf(fileName)]
  if (!kind) return null
  const mime = (mimeType || '').split(';')[0].trim().toLowerCase()
  return ATTACHMENT_TYPES[kind].acceptedMimes.includes(mime) ? kind : null
}

/** Kind from a stored path/file name (extension only), used by the ingestion pipeline. */
export function kindFromPath(filePath: string): AttachmentKind | null {
  return EXTENSION_TO_KIND[extensionOf(filePath)] ?? null
}

/** Short label shown on the attachment card, e.g. "DOCX". */
export function attachmentLabel(fileName: string): string {
  const kind = EXTENSION_TO_KIND[extensionOf(fileName)]
  return kind ? kind.toUpperCase() : extensionOf(fileName).toUpperCase() || 'FILE'
}

export function isPdfFileName(fileName: string): boolean {
  return EXTENSION_TO_KIND[extensionOf(fileName)] === 'pdf'
}
