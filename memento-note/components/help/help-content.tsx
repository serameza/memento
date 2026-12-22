import Link from 'next/link'
import { MarkdownAsync, type Components } from 'react-markdown'
import rehypeRaw from 'rehype-raw'
import remarkGfm from 'remark-gfm'
import { Sparkles } from 'lucide-react'
import { HelpFigure } from '@/components/help/help-figure'
import { helpImage } from '@/lib/help/images'
import { headingId } from '@/lib/help/topics'

type MarkdownNode = {
  type: string
  tagName?: string
  value?: string
  children?: MarkdownNode[]
}

function textOf(node?: MarkdownNode): string {
  return node?.value ?? node?.children?.map(textOf).join('') ?? ''
}

export function NeedsAi() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-ai-soft px-1.5 py-0.5 align-[0.08em] text-xs font-medium text-ai">
      <Sparkles className="size-3" aria-hidden />
      Needs AI
    </span>
  )
}

/** A screenshot, alone or in a row with others: `<p><img src="file" width="…" alt="…" title="caption"></p>`. */
async function Screenshot({ src, alt, title }: { src?: unknown; alt?: string; title?: string }) {
  return <HelpFigure image={await helpImage(String(src ?? ''))} alt={alt ?? ''} caption={title} />
}

const components: Components = {
  h2: ({ node, children }) => (
    <h2
      id={headingId(textOf(node as MarkdownNode))}
      className="mb-3 mt-14 scroll-mt-20 font-serif text-[1.65rem] leading-tight tracking-tight text-foreground first:mt-0"
    >
      {children}
    </h2>
  ),
  p: ({ node, children }) => {
    const parts = ((node as MarkdownNode | undefined)?.children ?? []).filter(
      (child) => child.type !== 'text' || child.value?.trim(),
    )
    if (parts.length > 0 && parts.every((child) => child.tagName === 'img')) {
      return parts.length === 1 ? (
        <div className="my-7">{children}</div>
      ) : (
        <div className="my-7 grid grid-cols-2 gap-4 sm:grid-cols-4">{children}</div>
      )
    }
    return <p className="my-4">{children}</p>
  },
  img: ({ src, alt, title }) => <Screenshot src={src} alt={alt} title={title} />,
  em: ({ node, children }) =>
    /^Needs? AI/.test(textOf(node as MarkdownNode)) ? <NeedsAi /> : <em>{children}</em>,
  a: ({ href, children }) => {
    const className =
      'text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
    const topic = href?.match(/^\.\/([a-z-]+)\.md(#.*)?$/)
    return topic ? (
      <Link href={`/help/${topic[1]}${topic[2] ?? ''}`} className={className}>
        {children}
      </Link>
    ) : (
      <a href={href} className={className}>
        {children}
      </a>
    )
  },
  ul: ({ children }) => (
    <ul className="my-4 list-disc space-y-2 ps-5 marker:text-faint-foreground">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-4 list-decimal space-y-2 ps-5 marker:text-muted-foreground">{children}</ol>
  ),
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  code: ({ children }) => (
    <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">
      {children}
    </code>
  ),
  kbd: ({ children }) => (
    <kbd className="inline-flex min-w-6 items-center justify-center rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-xs text-foreground shadow-sm">
      {children}
    </kbd>
  ),
  table: ({ children }) => (
    <div className="my-6 overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full border-collapse text-start text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-border px-4 py-2.5 text-start font-medium text-muted-foreground">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-border px-4 py-2.5 [tr:last-child_&]:border-b-0">{children}</td>
  ),
}

/** The text of a chapter. The Markdown comes from this repository, never from a person's notes. */
export function HelpContent({ markdown }: { markdown: string }) {
  return (
    <div className="text-[15px] leading-7 text-foreground/85">
      <MarkdownAsync
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw]}
        components={components}
      >
        {markdown}
      </MarkdownAsync>
    </div>
  )
}
