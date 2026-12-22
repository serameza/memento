import { describe, test, expect } from 'vitest'
import JSZip from 'jszip'
import ExcelJS from 'exceljs'
import {
  extractDocx,
  extractPlainText,
  extractPptx,
  extractXlsx,
  slideXmlToText,
  MAX_EXTRACTED_CHARS,
} from '../../lib/ai/services/office-extractors'
import { documentChunkingService } from '../../lib/ai/services/document-chunking.service'
import {
  kindFromPath,
  resolveAttachmentKind,
  attachmentLabel,
} from '../../lib/attachments/file-types'

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

async function buildDocx(paragraphs: string[]): Promise<Buffer> {
  const zip = new JSZip()
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
  )
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  )
  const body = paragraphs.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join('')
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
  )
  return zip.generateAsync({ type: 'nodebuffer' })
}

async function buildXlsx(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  const budget = wb.addWorksheet('Budget')
  budget.addRow(['Poste', 'Montant'])
  budget.addRow(['Formation zorglub', 1200])
  const empty = wb.addWorksheet('Vide')
  empty.getCell('A1').value = null
  const risks = wb.addWorksheet('Risques')
  risks.addRow(['Risque', 'Probabilité'])
  risks.addRow(['Retard fournisseur', { formula: '1+1', result: 2 }])
  return Buffer.from(await wb.xlsx.writeBuffer())
}

const slideXml = (...paragraphs: string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree>${paragraphs
    .map((p) => `<p:sp><p:txBody><a:p>${p}</a:p></p:txBody></p:sp>`)
    .join('')}</p:spTree></p:cSld></p:sld>`

async function buildPptx(): Promise<Buffer> {
  const zip = new JSZip()
  // File slide1 is shown SECOND in the deck, slide2 FIRST: order comes from presentation.xml.
  zip.file(
    'ppt/slides/slide1.xml',
    slideXml('<a:r><a:t>Conclusion </a:t></a:r><a:r><a:t>quokka</a:t></a:r>'),
  )
  zip.file(
    'ppt/slides/slide2.xml',
    slideXml(
      '<a:r><a:t>Introduction &amp; contexte</a:t></a:r>',
      '<a:r><a:t>Ligne deux</a:t></a:r>',
    ),
  )
  zip.file('ppt/slides/slide3.xml', slideXml('<a:endParaRPr/>'))
  zip.file(
    'ppt/presentation.xml',
    `<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId id="256" r:id="rId5"/><p:sldId id="257" r:id="rId4"/><p:sldId id="258" r:id="rId6"/></p:sldIdLst></p:presentation>`,
  )
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<Relationships><Relationship Id="rId4" Type="x" Target="slides/slide1.xml"/><Relationship Id="rId5" Type="x" Target="slides/slide2.xml"/><Relationship Id="rId6" Type="x" Target="slides/slide3.xml"/></Relationships>`,
  )
  return zip.generateAsync({ type: 'nodebuffer' })
}

describe('attachment file types', () => {
  test('extension AND mime must both be acceptable', () => {
    expect(resolveAttachmentKind('a.pdf', 'application/pdf')).toBe('pdf')
    expect(resolveAttachmentKind('a.PDF', 'application/pdf')).toBe('pdf')
    expect(resolveAttachmentKind('a.docx', DOCX_MIME)).toBe('docx')
    expect(resolveAttachmentKind('a.md', '')).toBe('md')
    expect(resolveAttachmentKind('a.csv', 'application/vnd.ms-excel')).toBe('csv')
    expect(resolveAttachmentKind('a.csv', 'text/csv; charset=utf-8')).toBe('csv')
  })

  test('rejects mismatches and unknown types', () => {
    expect(resolveAttachmentKind('a.pdf', 'text/html')).toBeNull()
    expect(resolveAttachmentKind('a.docx', 'application/pdf')).toBeNull()
    expect(resolveAttachmentKind('a.html', 'text/html')).toBeNull()
    expect(resolveAttachmentKind('a.exe', 'application/octet-stream')).toBeNull()
    expect(resolveAttachmentKind('noextension', 'text/plain')).toBeNull()
    expect(resolveAttachmentKind('.pdf', 'application/pdf')).toBeNull()
    expect(resolveAttachmentKind('a.docx.exe', DOCX_MIME)).toBeNull()
    expect(resolveAttachmentKind('a.pdf', 'application/octet-stream')).toBeNull()
  })

  test('stored path and labels', () => {
    expect(kindFromPath('/x/data/uploads/attachments/n/uuid.xlsx')).toBe('xlsx')
    expect(kindFromPath('/x/uuid.pdf')).toBe('pdf')
    expect(kindFromPath('/x/uuid')).toBeNull()
    expect(attachmentLabel('Plan.PPTX')).toBe('PPTX')
  })
})

describe('plain text extraction', () => {
  test('txt/md/csv are read as UTF-8 and the BOM is dropped', () => {
    const out = extractPlainText(Buffer.from('﻿nom;ville\nÉlodie;Genève\n', 'utf8'))
    expect(out.pages).toHaveLength(1)
    expect(out.pages[0].pageNumber).toBe(1)
    expect(out.pages[0].text).toBe('nom;ville\nÉlodie;Genève')
    expect(out.totalPages).toBeNull()
  })

  test('binary content is refused', () => {
    expect(() => extractPlainText(Buffer.from([0x41, 0x00, 0x42]))).toThrow()
  })

  test('text is capped', () => {
    const out = extractPlainText(Buffer.from('a'.repeat(MAX_EXTRACTED_CHARS + 5000)))
    expect(out.pages[0].text.length).toBe(MAX_EXTRACTED_CHARS)
  })
})

describe('docx extraction (mammoth)', () => {
  test('returns the paragraphs of a real .docx', async () => {
    const out = await extractDocx(
      await buildDocx(['Compte rendu du comité', 'Le mot unique est zorglub.']),
    )
    expect(out.pages).toHaveLength(1)
    expect(out.pages[0].text).toContain('Compte rendu du comité')
    expect(out.pages[0].text).toContain('zorglub')
    expect(out.totalPages).toBeNull()
  })

  test('a corrupt file fails with a clear message', async () => {
    await expect(extractDocx(Buffer.from('not a zip'))).rejects.toThrow(/not a valid Word/)
  })
})

describe('xlsx extraction (exceljs)', () => {
  test('one page per sheet, with the sheet name and joined cells', async () => {
    const out = await extractXlsx(await buildXlsx())
    expect(out.totalPages).toBe(3)
    expect(out.pages.map((p) => p.pageNumber)).toEqual([1, 3]) // empty sheet 2 skipped, numbering kept
    expect(out.pages[0].text).toContain('Budget')
    expect(out.pages[0].text).toContain('Formation zorglub | 1200')
    expect(out.pages[1].text).toContain('Risques')
    expect(out.pages[1].text).toContain('Retard fournisseur | 2')
  })

  test('a corrupt file fails with a clear message', async () => {
    await expect(extractXlsx(Buffer.from('not a zip'))).rejects.toThrow(/not a valid Excel/)
  })
})

describe('pptx extraction (jszip)', () => {
  test('slides follow the deck order, page = slide number', async () => {
    const out = await extractPptx(await buildPptx())
    expect(out.totalPages).toBe(3)
    expect(out.pages).toHaveLength(2) // slide 3 has no text
    expect(out.pages[0].pageNumber).toBe(1)
    expect(out.pages[0].text).toBe('Introduction & contexte\nLigne deux')
    expect(out.pages[1].pageNumber).toBe(2)
    expect(out.pages[1].text).toBe('Conclusion quokka')
  })

  test('falls back to file-number order without a slide list', async () => {
    const zip = new JSZip()
    zip.file('ppt/slides/slide10.xml', slideXml('<a:r><a:t>dix</a:t></a:r>'))
    zip.file('ppt/slides/slide2.xml', slideXml('<a:r><a:t>deux</a:t></a:r>'))
    const out = await extractPptx(await zip.generateAsync({ type: 'nodebuffer' }))
    expect(out.pages.map((p) => p.text)).toEqual(['deux', 'dix'])
  })

  test('a zip without slides is rejected', async () => {
    const zip = new JSZip()
    zip.file('hello.txt', 'x')
    await expect(extractPptx(await zip.generateAsync({ type: 'nodebuffer' }))).rejects.toThrow(
      /not a valid PowerPoint/,
    )
  })

  test('slideXmlToText handles line breaks and entities', () => {
    const xml = slideXml('<a:r><a:t>a &lt; b</a:t></a:r><a:br/><a:r><a:t>suite</a:t></a:r>')
    expect(slideXmlToText(xml)).toBe('a < b\nsuite')
  })
})

describe('chunking of unpaged documents', () => {
  test('a long single-page text is cut into several bounded chunks', () => {
    const text = Array.from(
      { length: 60 },
      (_, i) => `Paragraphe ${i} avec quelques mots pour remplir la ligne.`,
    ).join('\n\n')
    const chunks = documentChunkingService.chunk([{ pageNumber: 1, text }])
    expect(chunks.length).toBeGreaterThan(3)
    for (const c of chunks) {
      expect(c.pageNumber).toBe(1)
      expect(c.content.length).toBeLessThan(1400)
    }
    expect(chunks.map((c) => c.content).join(' ')).toContain('Paragraphe 59')
  })

  test('a single huge line is cut at word boundaries', () => {
    const text = 'mot '.repeat(2000)
    const chunks = documentChunkingService.chunk([{ pageNumber: 4, text }])
    expect(chunks.length).toBeGreaterThan(5)
    expect(chunks.every((c) => c.pageNumber === 4)).toBe(true)
  })
})
