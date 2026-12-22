import path from 'path'
import JSZip from 'jszip'
import { parseEnex } from './enex'
import { parseMarkdownFile, stripNotionId } from './markdown'
import type { ImportedNote } from './types'

const MAX_IMPORTED_NOTES = 5000
/** Decompressed bytes read from archives (zip bomb guard). */
const MAX_ARCHIVE_BYTES = 500 * 1024 * 1024

const MARKDOWN_EXT = new Set(['.md', '.markdown', '.txt'])

interface ParsedImport {
  notes: ImportedNote[]
  skippedFiles: string[]
  truncated: boolean
}

function baseName(fileName: string): string {
  return stripNotionId(path.basename(fileName, path.extname(fileName)))
}

async function parseZip(name: string, data: Buffer, result: ParsedImport): Promise<void> {
  const zip = await JSZip.loadAsync(data)
  let budget = MAX_ARCHIVE_BYTES
  const read = async (entry: JSZip.JSZipObject): Promise<Buffer | null> => {
    if (budget <= 0) return null
    const buf = await entry.async('nodebuffer')
    budget -= buf.length
    return budget >= 0 ? buf : null
  }

  const entries = Object.values(zip.files).filter((e) => !e.dir && !e.name.startsWith('__MACOSX/'))
  const archiveNotebook = baseName(name)

  for (const entry of entries) {
    if (result.notes.length >= MAX_IMPORTED_NOTES) {
      result.truncated = true
      return
    }
    const ext = path.extname(entry.name).toLowerCase()
    if (ext === '.enex') {
      const buf = await read(entry)
      if (buf) result.notes.push(...parseEnex(buf.toString('utf8'), baseName(entry.name)))
      continue
    }
    if (!MARKDOWN_EXT.has(ext)) continue // images, CSV, PDF…: only used as Markdown assets

    const buf = await read(entry)
    if (!buf) continue
    // Notion: one notebook per top-level folder; loose files go to a notebook named after the zip.
    const segments = entry.name.split('/')
    const notebook = segments.length > 1 ? stripNotionId(segments[0]) : archiveNotebook
    result.notes.push(
      await parseMarkdownFile({
        filePath: entry.name,
        text: buf.toString('utf8'),
        notebook,
        readAsset: async (relativePath) => {
          const asset = zip.file(path.posix.normalize(relativePath))
          return asset ? read(asset) : null
        },
      }),
    )
  }
}

/** Turns uploaded files (.enex, .md/.markdown/.txt, .zip of those or a Notion export) into notes. */
export async function parseImportFiles(
  files: Array<{ name: string; data: Buffer }>,
): Promise<ParsedImport> {
  const result: ParsedImport = { notes: [], skippedFiles: [], truncated: false }

  for (const file of files) {
    const ext = path.extname(file.name).toLowerCase()
    try {
      if (ext === '.enex') {
        result.notes.push(...parseEnex(file.data.toString('utf8'), baseName(file.name)))
      } else if (MARKDOWN_EXT.has(ext)) {
        result.notes.push(
          await parseMarkdownFile({
            filePath: file.name,
            text: file.data.toString('utf8'),
            notebook: 'Import',
          }),
        )
      } else if (ext === '.zip') {
        await parseZip(file.name, file.data, result)
      } else {
        result.skippedFiles.push(file.name)
      }
    } catch (err) {
      console.error('[import] file failed:', file.name, err)
      result.skippedFiles.push(file.name)
    }
  }

  if (result.notes.length > MAX_IMPORTED_NOTES) {
    result.notes = result.notes.slice(0, MAX_IMPORTED_NOTES)
    result.truncated = true
  }
  return result
}
