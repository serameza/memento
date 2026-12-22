import { describe, it, expect } from 'vitest'
import { validateAndSanitize, sanitizeNoteContent } from '../validation.js'

describe('note content written by agents', () => {
  it('keeps the editor markup (headings, links, task lists, columns, images)', () => {
    const html =
      '<h2>Titre</h2><p>Un <strong>texte</strong> &amp; <a href="https://x.fr">lien</a></p>' +
      '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>fait</p></li></ul>' +
      '<div data-type="columns" cols="2"><div data-type="column" index="0"><p>a</p></div></div><img src="/api/x.png" alt="x">'
    const r = validateAndSanitize('update_note', { id: 'n1', content: html })
    expect(r.success).toBe(true)
    expect(r.data.content).toBe(html)
  })

  it('removes dangerous markup', () => {
    expect(sanitizeNoteContent('<p>a</p><a href="jav&#x61;script:alert(1)">x</a>')).toBe(
      '<p>a</p><a>x</a>',
    )
    expect(sanitizeNoteContent('<p>a</p><style>p{}</style>')).toBe('<p>a</p>')
  })

  it('leaves Markdown and plain text untouched', () => {
    const md = '# Titre\n\n- a & b\n- x < y'
    expect(validateAndSanitize('create_note', { content: md }).data.content).toBe(md)
  })

  it('keeps titles as written (they are plain text, escaped when shown)', () => {
    const title = 'Budget <10k et >5k, voir <jean@ex.fr>'
    expect(validateAndSanitize('update_note', { id: 'n1', title }).data.title).toBe(title)
  })
})

describe('trash tools are reachable', () => {
  for (const [name, args] of [
    ['trash_note', { id: 'n1' }],
    ['restore_note', { id: 'n1' }],
    ['get_trash', {}],
  ]) {
    it(name, () => expect(validateAndSanitize(name, args).success).toBe(true))
  }
})
