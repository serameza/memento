interface ChunkInput {
  text: string
  pageNumber: number
}

interface DocumentChunkData {
  content: string
  chunkIndex: number
  pageNumber: number
  startChar: number
  endChar: number
  metadata?: string
}

class DocumentChunkingService {
  private readonly CHUNK_SIZE = 800
  private readonly OVERLAP = 200

  chunk(pages: ChunkInput[]): DocumentChunkData[] {
    const chunks: DocumentChunkData[] = []
    let globalIndex = 0
    let previousTail = ''

    for (const page of pages) {
      const text = page.text.trim()
      if (!text) continue

      const sections = this.splitSections(text)
      let buffer = previousTail
      let bufferStart = 0

      for (const section of sections) {
        if (buffer.length + section.length > this.CHUNK_SIZE && buffer.length > 0) {
          chunks.push({
            content: buffer.trim(),
            chunkIndex: globalIndex++,
            pageNumber: page.pageNumber,
            startChar: bufferStart,
            endChar: bufferStart + buffer.length,
          })
          previousTail = buffer.slice(-this.OVERLAP)
          buffer = previousTail + '\n' + section
          bufferStart += buffer.length - section.length - previousTail.length
        } else {
          buffer += (buffer ? '\n\n' : '') + section
        }
      }

      if (buffer.trim()) {
        chunks.push({
          content: buffer.trim(),
          chunkIndex: globalIndex++,
          pageNumber: page.pageNumber,
          startChar: bufferStart,
          endChar: bufferStart + buffer.length,
        })
        previousTail = buffer.slice(-this.OVERLAP)
      }
    }

    return chunks
  }

  private splitSections(text: string): string[] {
    const lines = text.split('\n')
    const sections: string[] = []
    let current = ''

    for (const line of lines) {
      const isHeading = /^(#{1,6}\s|[A-Z][A-Z\s]{5,}$)/.test(line.trim())
      if (isHeading && current.trim()) {
        sections.push(current.trim())
        current = line
      } else {
        current += (current ? '\n' : '') + line
      }
    }
    if (current.trim()) sections.push(current.trim())
    // Word, text and CSV files have no page breaks: a whole document can be one "page" with no
    // heading, which would otherwise become a single giant chunk. Cut oversized sections down.
    return sections.flatMap((section) => this.splitOversized(section))
  }

  private splitOversized(section: string): string[] {
    if (section.length <= this.CHUNK_SIZE) return [section]
    const pieces: string[] = []
    for (const paragraph of section.split(/\n{2,}/)) {
      for (const line of paragraph.length > this.CHUNK_SIZE ? paragraph.split('\n') : [paragraph]) {
        let rest = line.trim()
        while (rest.length > this.CHUNK_SIZE) {
          let cut = rest.lastIndexOf(' ', this.CHUNK_SIZE)
          if (cut < this.CHUNK_SIZE / 2) cut = this.CHUNK_SIZE
          pieces.push(rest.slice(0, cut).trim())
          rest = rest.slice(cut).trim()
        }
        if (rest) pieces.push(rest)
      }
    }
    return pieces
  }
}

export const documentChunkingService = new DocumentChunkingService()
