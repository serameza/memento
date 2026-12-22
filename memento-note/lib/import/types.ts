/** A note parsed from an external export (Evernote, Notion, Markdown), before it is saved. */
export interface ImportedAsset {
  /** Placeholder used in `html` until the asset is stored (e.g. `import-asset://<key>`). */
  key: string
  data: Buffer
  mime?: string
  fileName?: string
}

export interface ImportedNote {
  title: string
  /** HTML, possibly containing `import-asset://<key>` image sources. */
  html: string
  notebook?: string
  tags: string[]
  createdAt?: Date
  updatedAt?: Date
  assets: ImportedAsset[]
  /** Non-image files to store as note attachments (only PDFs are kept, like the attachments API). */
  attachments?: ImportedAsset[]
}

export const ASSET_PLACEHOLDER_PREFIX = 'import-asset://'
