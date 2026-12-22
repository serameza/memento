/**
 * Text extraction for attachments other than PDF: Word (.docx), Excel (.xlsx), PowerPoint (.pptx)
 * and plain text (.txt, .md, .csv). Pure functions on a Buffer, no database or filesystem access.
 *
 * "Page" means: sheet number for Excel, slide number for PowerPoint, 1 for the others.
 * Libraries: mammoth (Word), exceljs (Excel), jszip (PowerPoint XML). The npm "xlsx" package is
 * deliberately not used (unmaintained on npm, known vulnerabilities).
 */
import JSZip from 'jszip'

interface ExtractedPageText {
  pageNumber: number
  text: string
}

interface ExtractedFile {
  pages: ExtractedPageText[]
  /** Pages / sheets / slides when the format has them, null otherwise. */
  totalPages: number | null
}

/** Hard cap on the text kept from one file (characters). */
export const MAX_EXTRACTED_CHARS = 2_000_000
/** Cap on what Office files may decompress to (zip bomb guard; the upload itself is limited to 20 MB). */
const MAX_UNCOMPRESSED_BYTES = 300 * 1024 * 1024
const MAX_SLIDES = 2000
const MAX_SHEETS = 200

function clean(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .trim()
}

/** Keeps pages in order until the total text reaches the cap. */
function applyCap(pages: ExtractedPageText[]): ExtractedPageText[] {
  const out: ExtractedPageText[] = []
  let total = 0
  for (const page of pages) {
    if (total >= MAX_EXTRACTED_CHARS) break
    const room = MAX_EXTRACTED_CHARS - total
    const text = page.text.length > room ? page.text.slice(0, room) : page.text
    total += text.length
    out.push({ pageNumber: page.pageNumber, text })
  }
  return out
}

function assertZipIsReasonable(zip: JSZip): void {
  let total = 0
  zip.forEach((_path, entry) => {
    const size = (entry as unknown as { _data?: { uncompressedSize?: number } })._data
      ?.uncompressedSize
    if (typeof size === 'number') total += size
  })
  if (total > MAX_UNCOMPRESSED_BYTES) {
    throw new Error('The file expands to too much data to be processed')
  }
}

async function openZip(buffer: Buffer, label: string): Promise<JSZip> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(buffer)
  } catch {
    throw new Error(`This file is not a valid ${label} document`)
  }
  assertZipIsReasonable(zip)
  return zip
}

// ── Plain text ───────────────────────────────────────────────────────────────

export function extractPlainText(buffer: Buffer): ExtractedFile {
  // Strip a UTF-8 BOM; invalid sequences become U+FFFD instead of throwing.
  let text = buffer.toString('utf8')
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  if (text.includes('\u0000')) throw new Error('This file does not look like text')
  return { pages: applyCap([{ pageNumber: 1, text: clean(text) }]), totalPages: null }
}

// ── Word ─────────────────────────────────────────────────────────────────────

export async function extractDocx(buffer: Buffer): Promise<ExtractedFile> {
  await openZip(buffer, 'Word')
  const mammoth = await import('mammoth')
  const result = await mammoth.extractRawText({ buffer })
  return { pages: applyCap([{ pageNumber: 1, text: clean(result.value) }]), totalPages: null }
}

// ── Excel ────────────────────────────────────────────────────────────────────

export async function extractXlsx(buffer: Buffer): Promise<ExtractedFile> {
  await openZip(buffer, 'Excel')
  const ExcelJS = (await import('exceljs')).default
  const workbook = new ExcelJS.Workbook()
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer)
  } catch {
    throw new Error('This file is not a valid Excel document')
  }

  const pages: ExtractedPageText[] = []
  let sheetIndex = 0
  let chars = 0
  for (const sheet of workbook.worksheets) {
    sheetIndex++
    if (sheetIndex > MAX_SHEETS || chars >= MAX_EXTRACTED_CHARS) break
    const lines: string[] = [sheet.name]
    sheet.eachRow({ includeEmpty: false }, (row) => {
      if (chars >= MAX_EXTRACTED_CHARS) return
      const cells: string[] = []
      row.eachCell({ includeEmpty: false }, (cell) => {
        let value = ''
        try {
          value = String(cell.text ?? '')
            .replace(/\s+/g, ' ')
            .trim()
        } catch {
          value = ''
        }
        if (value) cells.push(value)
      })
      if (cells.length > 0) {
        const line = cells.join(' | ')
        chars += line.length + 1
        lines.push(line)
      }
    })
    // A sheet with only its name has no content: skip it but keep numbering stable.
    if (lines.length > 1) pages.push({ pageNumber: sheetIndex, text: clean(lines.join('\n')) })
  }
  return { pages: applyCap(pages), totalPages: workbook.worksheets.length }
}

// ── PowerPoint ───────────────────────────────────────────────────────────────

function decodeXmlText(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, '&')
}

/** Text of one slide's XML: one line per paragraph (a:p), runs (a:t) concatenated. */
export function slideXmlToText(xml: string): string {
  const paragraphs = xml.match(/<a:p(?:\s[^>]*)?>[\s\S]*?<\/a:p>/g) ?? []
  const lines: string[] = []
  for (const paragraph of paragraphs) {
    const parts: string[] = []
    const re = /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>|<a:br\s*\/?>/g
    let m: RegExpExecArray | null
    while ((m = re.exec(paragraph)) !== null) {
      parts.push(m[1] === undefined ? '\n' : decodeXmlText(m[1]))
    }
    const line = parts.join('').trim()
    if (line) lines.push(line)
  }
  return lines.join('\n')
}

export async function extractPptx(buffer: Buffer): Promise<ExtractedFile> {
  const zip = await openZip(buffer, 'PowerPoint')

  const slidePaths = new Map<number, string>()
  zip.forEach((path) => {
    const m = /^ppt\/slides\/slide(\d+)\.xml$/.exec(path)
    if (m) slidePaths.set(Number(m[1]), path)
  })
  if (slidePaths.size === 0) throw new Error('This file is not a valid PowerPoint document')

  // Slide order = the presentation's slide list (file numbers can differ after reordering).
  let ordered = [...slidePaths.keys()].sort((a, b) => a - b).map((n) => slidePaths.get(n)!)
  try {
    const presentation = await zip.file('ppt/presentation.xml')?.async('string')
    const rels = await zip.file('ppt/_rels/presentation.xml.rels')?.async('string')
    if (presentation && rels) {
      const targetById = new Map<string, string>()
      for (const rel of rels.match(/<Relationship\s[^>]*>/g) ?? []) {
        const id = /\sId="([^"]+)"/.exec(rel)?.[1]
        const target = /\sTarget="([^"]+)"/.exec(rel)?.[1]
        if (id && target) targetById.set(id, target.replace(/^\/?(ppt\/)?/, 'ppt/'))
      }
      const fromList: string[] = []
      for (const m of presentation.matchAll(/<p:sldId\s[^>]*r:id="([^"]+)"/g)) {
        const target = targetById.get(m[1])
        if (target && zip.file(target)) fromList.push(target)
      }
      if (fromList.length > 0) ordered = fromList
    }
  } catch {
    // keep numeric order
  }
  ordered = ordered.slice(0, MAX_SLIDES)

  const pages: ExtractedPageText[] = []
  for (let i = 0; i < ordered.length; i++) {
    const xml = await zip.file(ordered[i])!.async('string')
    const text = clean(slideXmlToText(xml))
    if (text) pages.push({ pageNumber: i + 1, text })
  }
  return { pages: applyCap(pages), totalPages: ordered.length }
}
