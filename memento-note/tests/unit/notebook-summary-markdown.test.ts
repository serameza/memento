import { describe, expect, it } from 'vitest'
import { cleanSummaryMarkdown } from '@/lib/ai/notebook-summary-markdown'

describe('cleanSummaryMarkdown', () => {
  it('drops emojis and the title, and turns « • » runs into list items', () => {
    const raw = [
      '# 📊 Synthèse du Carnet thermodynamique',
      '',
      '## 🌍 Thèmes Principaux',
      '• **Lois** : premier principe • **Potentiels** : Helmholtz',
      '',
      '## ⚠️ Points d’attention',
      'Pièges : • Ne pas confondre • COP > 1',
    ].join('\n')
    expect(cleanSummaryMarkdown(raw)).toBe(
      [
        '## Thèmes Principaux',
        '- **Lois** : premier principe',
        '- **Potentiels** : Helmholtz',
        '',
        '## Points d’attention',
        'Pièges :',
        '',
        '- Ne pas confondre',
        '- COP > 1',
      ].join('\n'),
    )
  })

  it('leaves clean Markdown alone', () => {
    const md =
      '## Vue d’ensemble\nTexte [1].\n\n### Thème\n- **Clé** : fait [2][3]\n- [ ] Relancer Dupont — 12 nov. [4]'
    expect(cleanSummaryMarkdown(md)).toBe(md)
  })
})
