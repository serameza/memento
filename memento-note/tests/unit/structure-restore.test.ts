import { describe, it, expect } from 'vitest'
import { restoreDroppedLines, wordCoverage } from '@/lib/ai/structure-note'

const source = [
  'Séance du lundi 27 octobre · Julien Moreau · reconversion vers la formation',
  '',
  'Il a peur de perdre son statut de cadre, pas son salaire. Ses anciens collègues l’ont encouragé.',
  '',
  '- écrire son pitch en trois phrases',
  '- rencontrer une formatrice de son réseau avant le 14 novembre',
].join('\n')

describe('restoreDroppedLines', () => {
  it('puts back a dropped first line on top', () => {
    const model =
      '## Ce qu’il a dit\n\nIl a peur de perdre son statut de cadre, pas son salaire. Ses anciens collègues l’ont encouragé.\n\n## Prochaines étapes\n\n- écrire son pitch en trois phrases\n- rencontrer une formatrice de son réseau avant le 14 novembre'
    expect(wordCoverage(source, model)).toBeLessThan(0.85)
    const fixed = restoreDroppedLines(source, model)
    expect(fixed.startsWith('Séance du lundi 27 octobre')).toBe(true)
    expect(wordCoverage(source, fixed)).toBe(1)
  })

  it('appends a dropped line from the middle at the end', () => {
    const model =
      'Séance du lundi 27 octobre · Julien Moreau · reconversion vers la formation\n\n## Étapes\n\n- écrire son pitch en trois phrases\n- rencontrer une formatrice de son réseau avant le 14 novembre'
    const fixed = restoreDroppedLines(source, model)
    expect(fixed.endsWith('Ses anciens collègues l’ont encouragé.')).toBe(true)
  })

  it('changes nothing when nothing is missing', () => {
    const model = `## Séance\n\n${source}`
    expect(restoreDroppedLines(source, model)).toBe(model)
  })

  it('does not mask a rewrite: too much missing stays missing', () => {
    const model =
      '## Résumé\n\nLe client hésite à changer de métier et doit préparer une courte présentation.'
    expect(restoreDroppedLines(source, model)).toBe(model)
  })
})
