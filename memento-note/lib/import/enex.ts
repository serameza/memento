import { createHash } from 'crypto'
import * as cheerio from 'cheerio'
import type { AnyNode } from 'domhandler'
import { ASSET_PLACEHOLDER_PREFIX, type ImportedAsset, type ImportedNote } from './types'

/** ENEX dates look like 20240131T094512Z. */
function parseEnexDate(value: string | undefined): Date | undefined {
  const m = value?.trim().match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/)
  if (!m) return undefined
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]))
  return Number.isNaN(d.getTime()) ? undefined : d
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const BLOCK_TAGS = new Set([
  'div',
  'p',
  'ul',
  'ol',
  'li',
  'table',
  'blockquote',
  'pre',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
])
const HAS_BLOCK_CONTENT = /<(div|p|ul|ol|table|blockquote|pre|hr|h[1-6])[\s>/]/i

function isBlank(node: AnyNode): boolean {
  return node.type === 'text' && !(node as { data?: string }).data?.trim()
}

/** TipTap task item holding `inner` (inline content gets a paragraph, block content is kept). */
function taskItemHtml(checked: boolean, inner: string): string {
  const body = HAS_BLOCK_CONTENT.test(inner) ? inner : `<p>${inner.trim()}</p>`
  return `<li data-type="taskItem" data-checked="${checked}">${body}</li>`
}

/** Appends `<li>` to the task list right before `el` when there is one, else wraps it in a new list. */
function placeTaskItem(
  $: cheerio.CheerioAPI,
  el: cheerio.Cheerio<AnyNode>,
  item: string,
  replace: boolean,
) {
  let prev = el[0].prev
  while (prev && isBlank(prev)) prev = prev.prev
  const prevList =
    prev && prev.type === 'tag' && prev.name === 'ul' && $(prev).attr('data-type') === 'taskList'
      ? $(prev)
      : null
  if (prevList) {
    prevList.append(item)
    if (replace) el.remove()
  } else {
    const list = `<ul data-type="taskList">${item}</ul>`
    if (replace) el.replaceWith(list)
    else el.before(list)
  }
}

/** Turns Evernote `<en-todo/>` check boxes into TipTap task lists, grouping consecutive items. */
function convertTodos($: cheerio.CheerioAPI): void {
  for (let guard = 0; guard < 100000; guard++) {
    const todo = $('en-todo').first()
    if (!todo.length) return
    const checked = todo.attr('checked') === 'true'
    const parent = todo.parent()
    const parentName = (parent[0] as { name?: string } | undefined)?.name?.toLowerCase()
    const first = parent
      .contents()
      .toArray()
      .find((n) => !isBlank(n))
    const startsBlock = first === todo[0]

    if (startsBlock && parentName === 'li') {
      // A list item: the whole list becomes a task list (TipTap only allows task items inside it).
      todo.remove()
      const list = parent.parent()
      const listName = (list[0] as { name?: string } | undefined)?.name?.toLowerCase()
      const makeItem = (item: cheerio.Cheerio<AnyNode>, isChecked: boolean) => {
        item.attr('data-type', 'taskItem')
        item.attr('data-checked', String(isChecked))
        const inner = item.html() || ''
        if (!HAS_BLOCK_CONTENT.test(inner)) item.html(`<p>${inner.trim()}</p>`)
      }
      if (listName === 'ul' || listName === 'ol') {
        list[0].tagName = 'ul'
        list.attr('data-type', 'taskList')
        makeItem(parent, checked)
        // Siblings without a check box become unchecked items; those with one are handled in turn.
        list.children('li').each((_, li) => {
          const item = $(li)
          if (item.attr('data-type') !== 'taskItem' && !item.find('en-todo').length)
            makeItem(item, false)
        })
      } else {
        parent.replaceWith(
          `<ul data-type="taskList">${taskItemHtml(checked, parent.html() || '')}</ul>`,
        )
      }
    } else if (startsBlock && (parentName === 'div' || parentName === 'p')) {
      todo.remove()
      placeTaskItem($, parent, taskItemHtml(checked, parent.html() || ''), true)
    } else {
      // Not at the start of a block: take what follows up to the next line break / block.
      const rest: AnyNode[] = []
      let next = todo[0].next
      while (
        next &&
        !(next.type === 'tag' && (next.name === 'br' || BLOCK_TAGS.has(next.name.toLowerCase())))
      ) {
        rest.push(next)
        next = next.next
      }
      const holder = $('<span></span>')
      for (const n of rest) holder.append(n)
      const item = taskItemHtml(checked, holder.html() || '')
      if (next && next.type === 'tag' && next.name === 'br') $(next).remove()
      placeTaskItem($, todo, item, false)
      todo.remove()
    }
  }
}

/**
 * Converts ENML (Evernote's XHTML dialect) to plain HTML:
 * images become placeholders resolved at save time, other attachments a text mention,
 * check boxes TipTap task lists.
 */
function enmlToHtml(enml: string, assetsByHash: Map<string, ImportedAsset>): string {
  const $ = cheerio.load(enml, { xml: { xmlMode: true } })
  $('en-media').each((_, el) => {
    const media = $(el)
    const asset = assetsByHash.get((media.attr('hash') || '').toLowerCase())
    const type = media.attr('type') || asset?.mime || ''
    if (asset && type.startsWith('image/')) {
      media.replaceWith(
        `<img src="${ASSET_PLACEHOLDER_PREFIX}${asset.key}" alt="${escapeHtml(asset.fileName || '')}" />`,
      )
    } else {
      const name = asset?.fileName || type || 'attachment'
      media.replaceWith(`<em>[${escapeHtml(name)}]</em>`)
    }
  })
  convertTodos($)
  $('en-crypt').replaceWith('<em>[encrypted]</em>')
  const root = $('en-note')
  return (root.length ? root.html() : $.root().html()) || ''
}

/** Parses one .enex file; every note goes to `notebook` (Evernote exports one notebook per file). */
export function parseEnex(xml: string, notebook: string): ImportedNote[] {
  const $ = cheerio.load(xml, { xml: { xmlMode: true } })
  const notes: ImportedNote[] = []

  $('note').each((index, el) => {
    const note = $(el)
    const assets: ImportedAsset[] = []
    const attachments: ImportedAsset[] = []
    const assetsByHash = new Map<string, ImportedAsset>()

    note.children('resource').each((resIndex, resEl) => {
      const res = $(resEl)
      const base64 = res.children('data').text().replace(/\s+/g, '')
      if (!base64) return
      const data = Buffer.from(base64, 'base64')
      const asset: ImportedAsset = {
        key: `enex-${index}-${resIndex}`,
        data,
        mime: res.children('mime').text().trim() || undefined,
        fileName: res.find('resource-attributes > file-name').text().trim() || undefined,
      }
      assets.push(asset)
      if (!(asset.mime || '').startsWith('image/')) attachments.push(asset)
      assetsByHash.set(createHash('md5').update(data).digest('hex'), asset)
    })

    const tags = note
      .children('tag')
      .map((_, t) => $(t).text().trim())
      .get()
      .filter(Boolean)
    notes.push({
      title: note.children('title').text().trim() || 'Untitled',
      html: enmlToHtml(note.children('content').text(), assetsByHash),
      notebook,
      tags,
      createdAt: parseEnexDate(note.children('created').text()),
      updatedAt: parseEnexDate(note.children('updated').text()),
      assets,
      attachments,
    })
  })

  return notes
}
