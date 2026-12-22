'use client'

import { Node, mergeAttributes } from '@tiptap/core'
import { ReactNodeViewRenderer, NodeViewWrapper } from '@tiptap/react'
import { Link2, Trash2, X, ExternalLink, Loader2 } from 'lucide-react'
import { useState, useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'

interface PreviewData {
  title: string
  description: string
  image: string | null
  favicon: string | null
  siteName: string | null
}

const LinkPreviewView = ({ node, updateAttributes, deleteNode, selected }: any) => {
  const { t } = useLanguage()
  const url = node.attrs.url as string
  const cached = node.attrs.preview as PreviewData | null
  const [loading, setLoading] = useState(!cached && !!url)
  const [error, setError] = useState(false)
  const fetchedRef = useRef<string | null>(null)

  useEffect(() => {
    if (!url || cached || fetchedRef.current === url) return
    fetchedRef.current = url
    setLoading(true)
    setError(false)

    fetch(`/api/link-preview?url=${encodeURIComponent(url)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          updateAttributes({ preview: data })
        } else {
          setError(true)
        }
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [url, cached, updateAttributes])

  const unwrap = () => {
    deleteNode()
  }

  const domain = (() => {
    try {
      return new URL(url).hostname.replace('www.', '')
    } catch {
      return url
    }
  })()

  return (
    <NodeViewWrapper className="link-preview-block my-4" dir="auto" data-selected={selected}>
      <div
        className={cn(
          'group/lp relative overflow-hidden rounded-lg border border-border bg-background transition-colors duration-150 hover:bg-surface-subtle motion-reduce:transition-none',
          selected && 'ring-2 ring-ring',
        )}
      >
        <div className="flex flex-col sm:flex-row">
          {cached?.image && (
            <div className="h-28 shrink-0 overflow-hidden border-b border-border bg-muted sm:h-auto sm:w-40 sm:border-b-0 sm:border-e">
              <img
                src={`/api/image-proxy?url=${encodeURIComponent(cached.image)}`}
                alt=""
                className="w-full h-full object-cover"
                onError={(e) => {
                  ;(e.target as HTMLImageElement).parentElement!.style.display = 'none'
                }}
              />
            </div>
          )}
          <div className="min-w-0 flex-1 px-3 py-2.5">
            {loading ? (
              <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                <span>{t('richTextEditor.linkPreviewLoading')}</span>
              </div>
            ) : error ? (
              <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <Link2 className="size-3.5 shrink-0" />
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate text-foreground underline-offset-2 hover:underline"
                >
                  {url}
                </a>
              </div>
            ) : cached ? (
              <>
                <div className="mb-0.5 flex items-start justify-between gap-2 pe-12">
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="line-clamp-2 text-[13px] font-medium leading-snug text-foreground underline-offset-2 hover:underline"
                  >
                    {cached.title || domain}
                  </a>
                </div>
                {cached.description && (
                  <p className="mb-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {cached.description}
                  </p>
                )}
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {cached.favicon && (
                    <img
                      src={`/api/image-proxy?url=${encodeURIComponent(cached.favicon)}`}
                      alt=""
                      className="w-3.5 h-3.5 rounded-sm"
                      onError={(e) => {
                        ;(e.target as HTMLImageElement).style.display = 'none'
                      }}
                    />
                  )}
                  <span className="truncate">{cached.siteName || domain}</span>
                </div>
              </>
            ) : null}
          </div>
        </div>

        <div className="absolute top-1.5 end-1.5 flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover/lp:opacity-100 group-focus-within/lp:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            contentEditable={false}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label={domain}
            title={domain}
          >
            <ExternalLink className="size-3.5 rtl:-scale-x-100" />
          </a>
          <button
            type="button"
            onClick={unwrap}
            contentEditable={false}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            title={t('richTextEditor.linkPreviewUnwrap')}
            aria-label={t('richTextEditor.linkPreviewUnwrap')}
          >
            <X className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={deleteNode}
            contentEditable={false}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
            title={t('richTextEditor.linkPreviewDelete')}
            aria-label={t('richTextEditor.linkPreviewDelete')}
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </div>
    </NodeViewWrapper>
  )
}

export const LinkPreviewExtension = Node.create({
  name: 'linkPreviewBlock',

  group: 'block',

  atom: true,

  defining: true,

  isolating: true,

  addAttributes() {
    return {
      url: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-url') || '',
        renderHTML: (attrs) => ({ 'data-url': attrs.url }),
      },
      preview: {
        default: null,
        parseHTML: (el) => {
          const raw = el.getAttribute('data-preview')
          if (!raw) return null
          try {
            return JSON.parse(raw)
          } catch {
            return null
          }
        },
        renderHTML: (attrs) => {
          if (!attrs.preview) return {}
          return { 'data-preview': JSON.stringify(attrs.preview) }
        },
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-type="link-preview-block"]' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    const url = node.attrs.url || ''
    const preview = node.attrs.preview as PreviewData | null
    const searchText = preview
      ? `${preview.title || ''} ${preview.description || ''} ${url}`.trim()
      : url

    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'link-preview-block',
        'data-url': url,
        class: 'link-preview-block',
      }),
      ['div', { class: 'link-preview-searchable', style: 'display:none' }, searchText],
    ]
  },

  addNodeView() {
    return ReactNodeViewRenderer(LinkPreviewView)
  },
})

export function insertLinkPreview(editor: any, url: string) {
  if (!url?.trim()) return
  editor
    .chain()
    .focus()
    .insertContent({
      type: 'linkPreviewBlock',
      attrs: { url: url.trim(), preview: null },
    })
    .run()
}
