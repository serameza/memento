import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'
import { kindFromPath } from '@/lib/attachments/file-types'
import { extractDocx, extractPlainText, extractPptx, extractXlsx } from './office-extractors'

type Pdfjs = typeof import('pdfjs-dist/legacy/build/pdf.mjs')

let pdfjsPromise: Promise<Pdfjs> | null = null

/**
 * pdfjs reads `DOMMatrix` while it loads, and takes it from the native package @napi-rs/canvas.
 * It is loaded on first use, not with this file: when that package was missing from the server
 * image, every route importing this file (imports, attachments) answered 500. Reading the text
 * of a PDF never uses a matrix, so an empty class is enough when the package is absent.
 */
function loadPdfjs(): Promise<Pdfjs> {
  pdfjsPromise ??= (async () => {
    if (!globalThis.DOMMatrix) {
      let native: { DOMMatrix?: typeof DOMMatrix } = {}
      try {
        native = createRequire(path.join(process.cwd(), 'package.json'))('@napi-rs/canvas')
      } catch {
        console.warn('[document-extraction] @napi-rs/canvas is missing: PDF text only')
      }
      globalThis.DOMMatrix = native.DOMMatrix ?? (class {} as unknown as typeof DOMMatrix)
    }
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs')
    pdfjsLib.GlobalWorkerOptions.workerSrc = path.join(
      process.cwd(),
      'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs',
    )
    return pdfjsLib
  })().catch((error) => {
    pdfjsPromise = null
    throw error
  })
  return pdfjsPromise
}

interface ExtractedPage {
  pageNumber: number
  text: string
}

interface ExtractedDocument {
  pages: ExtractedPage[]
  /** Pages for PDF, sheets for Excel, slides for PowerPoint; null when the format has none. */
  totalPages: number | null
  metadata: { title?: string; author?: string }
}

class DocumentExtractionService {
  /** Extracts the text of any supported attachment, chosen by the stored file's extension. */
  async extract(filePath: string): Promise<ExtractedDocument> {
    const kind = kindFromPath(filePath)
    if (!kind) throw new Error('Unsupported file type')
    if (kind === 'pdf') return this.extractPdf(filePath)

    const buffer = fs.readFileSync(filePath)
    const result =
      kind === 'docx'
        ? await extractDocx(buffer)
        : kind === 'xlsx'
          ? await extractXlsx(buffer)
          : kind === 'pptx'
            ? await extractPptx(buffer)
            : extractPlainText(buffer)
    return { pages: result.pages, totalPages: result.totalPages, metadata: {} }
  }

  async extractPdf(filePath: string): Promise<ExtractedDocument> {
    const dataBuffer = fs.readFileSync(filePath)
    const pdfjsLib = await loadPdfjs()
    const doc = await pdfjsLib.getDocument({
      data: new Uint8Array(dataBuffer),
      useSystemFonts: true,
      useWorkerFetch: false,
      isEvalSupported: false,
    }).promise

    const pages: ExtractedPage[] = []
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      const text = content.items.map((item: any) => item.str).join(' ')
      pages.push({ pageNumber: i, text })
    }

    const metadata = (await doc.getMetadata().catch(() => null)) as any

    return {
      pages,
      totalPages: doc.numPages,
      metadata: {
        title: metadata?.info?.Title,
        author: metadata?.info?.Author,
      },
    }
  }
}

export const documentExtractionService = new DocumentExtractionService()
