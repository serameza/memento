import { describe, expect, it } from 'vitest'
import { structuredMarkdownToNoteHtml, wordCoverage } from '@/lib/ai/structure-note'

describe('structuredMarkdownToNoteHtml', () => {
  it('turns directives into the editor blocks', () => {
    const md = [
      '[toc]',
      '## Décisions',
      ':::callout success Décidé',
      '- Lancer le pilote',
      ':::',
      ':::columns',
      '**Pour**',
      '- rapide',
      '+++',
      '**Contre**',
      '- cher',
      ':::',
      ':::toggle Données brutes',
      '| a | b |',
      '|---|---|',
      '| 1 | 2 |',
      ':::',
      '- [ ] Relancer Dupont — 12 nov.',
      '- [x] Envoyer le devis',
    ].join('\n')
    const html = structuredMarkdownToNoteHtml(md)
    expect(html).toContain('<div data-type="outline-block"></div>')
    expect(html).toContain('<h2>Décisions</h2>')
    expect(html).toMatch(
      /<div data-type="callout-block" data-callout-type="success"><p><strong>Décidé<\/strong><\/p>\s*<ul>\s*<li>Lancer le pilote<\/li>/,
    )
    expect(html).toMatch(
      /<div data-type="columns" cols="2"><div data-type="column" index="0">[\s\S]*Pour[\s\S]*<div data-type="column" index="1">[\s\S]*Contre/,
    )
    expect(html).toContain('<p><strong>Données brutes</strong></p>')
    expect(html).toMatch(/<div data-type="toggle-block" data-opened="false"><table>/)
    expect(html).toContain(
      '<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>Relancer Dupont — 12 nov.</p></li><li data-type="taskItem" data-checked="true"><p>Envoyer le devis</p></li></ul>',
    )
  })

  it('puts images back where the model left them, and the dropped ones at the end', () => {
    const images = [
      { index: 1, url: '/uploads/a.png', alt: 'schéma' },
      { index: 2, url: '/uploads/b.png', alt: '' },
    ]
    const html = structuredMarkdownToNoteHtml('## Schéma\n\n[Image 1: schéma]\n\nTexte.', images)
    expect(html).toContain('<p><img src="/uploads/a.png" alt="schéma"></p>')
    expect(html.trim().endsWith('<p><img src="/uploads/b.png" alt=""></p>')).toBe(true)
  })

  it('keeps formulas as equation blocks', () => {
    expect(structuredMarkdownToNoteHtml('$$\nE = mc^2\n$$')).toContain(
      'data-type="math-equation" data-latex="E = mc^2"',
    )
  })
})

describe('wordCoverage', () => {
  it('is high for a re-layout and low for a rewrite', () => {
    const original =
      'Le client Dupont attend le devis révisé avant vendredi. Budget maximum quinze mille euros.'
    expect(
      wordCoverage(
        original,
        '## Client\n- **Dupont** attend le devis révisé avant vendredi.\n- Budget maximum : quinze mille euros.',
      ),
    ).toBe(1)
    expect(
      wordCoverage(original, 'Un prospect souhaite une nouvelle offre rapidement.'),
    ).toBeLessThan(0.3)
  })
})

describe('structure blocks added on 2026-11-08', () => {
  it('turns ==text== into a highlight, but not inside code', () => {
    const html = structuredMarkdownToNoteHtml('Budget validé : ==12 000 €== pour `a==b==c`.')
    expect(html).toContain('<mark>12 000 €</mark>')
    expect(html).toContain('<code>a==b==c</code>')
  })

  it('turns a web address alone on its line into a link card, keeps quotes and separators', () => {
    const html = structuredMarkdownToNoteHtml(
      '> « On veut démarrer en janvier. »\n\n---\n\nhttps://example.com/programme.\n\nVoir https://example.com dans le texte.',
    )
    expect(html).toContain('<blockquote>')
    expect(html).toContain('<hr>')
    expect(html).toContain(
      '<div data-type="link-preview-block" data-url="https://example.com/programme"></div>',
    )
    expect(html).toMatch(/<p>Voir .*https:\/\/example\.com.* dans le texte\.<\/p>/)
  })
})
