import { describe, expect, it } from 'vitest'
import {
  countEntryNotes,
  groupNotesByPrefix,
  normalizePrefix,
  splitTitle,
} from '@/components/sidebar/group-notes'

const n = (id: string, title: string) => ({ id, title })

describe('splitTitle', () => {
  it('splits on every supported separator', () => {
    for (const sep of [' · ', ' — ', ' – ', ' - ', ' : ', ' | ']) {
      expect(splitTitle(`Julien Moreau${sep}Séance 1`)).toEqual({
        head: 'Julien Moreau',
        rest: 'Séance 1',
      })
    }
  })

  it('splits at the first separator only', () => {
    expect(splitTitle('Julien · Séance 3 · Reconversion')).toEqual({
      head: 'Julien',
      rest: 'Séance 3 · Reconversion',
    })
  })

  it('does not split unspaced hyphens, colons or times', () => {
    expect(splitTitle('Rendez-vous')).toBeNull()
    expect(splitTitle('Note: idée')).toBeNull()
    expect(splitTitle('Appel 10:30')).toBeNull()
    expect(splitTitle('Julien - ')).toBeNull()
    expect(splitTitle(' - Séance')).toBeNull()
  })
})

describe('normalizePrefix', () => {
  it('ignores case, accents and spacing', () => {
    expect(normalizePrefix('  JULIEN   Moreau ')).toBe(normalizePrefix('julien moreau'))
    expect(normalizePrefix('Élodie')).toBe(normalizePrefix('elodie'))
  })

  it('unifies Arabic and Persian letter variants and ignores ZWNJ', () => {
    expect(normalizePrefix('علي')).toBe(normalizePrefix('علی'))
    expect(normalizePrefix('می‌خواهم')).toBe(normalizePrefix('میخواهم'))
  })
})

describe('groupNotesByPrefix', () => {
  it('groups notes sharing a first segment and strips the prefix', () => {
    const out = groupNotesByPrefix([
      n('1', 'Julien Moreau · Séance 1 · Pistes de métiers'),
      n('2', 'Julien Moreau · Séance 2 · Valeurs'),
      n('3', 'Julien Moreau · Séance 3 · Reconversion'),
    ])
    expect(out).toHaveLength(1)
    const g = out[0]
    if (g.kind !== 'group') throw new Error('expected a group')
    expect(g.label).toBe('Julien Moreau')
    expect(g.members.map((m) => m.childTitle)).toEqual([
      'Séance 1 · Pistes de métiers',
      'Séance 2 · Valeurs',
      'Séance 3 · Reconversion',
    ])
    expect(g.members.map((m) => m.note.id)).toEqual(['1', '2', '3'])
  })

  it('never groups a single note', () => {
    const out = groupNotesByPrefix([
      n('1', 'Julien · Séance 1'),
      n('2', 'Marie · Séance 1'),
      n('3', 'Idée'),
    ])
    expect(out.every((e) => e.kind === 'note')).toBe(true)
    expect(out.map((e) => (e.kind === 'note' ? e.note.id : ''))).toEqual(['1', '2', '3'])
  })

  it('compares without regard to case, accents and whitespace, and shows the most common spelling', () => {
    const out = groupNotesByPrefix([
      n('1', 'elodie martin - Bilan'),
      n('2', 'Élodie Martin — Suivi'),
      n('3', 'Élodie  Martin : Plan'),
    ])
    expect(out).toHaveLength(1)
    const g = out[0]
    if (g.kind !== 'group') throw new Error('expected a group')
    expect(g.label).toBe('Élodie Martin')
    expect(g.members).toHaveLength(3)
  })

  it('keeps the incoming order and puts a group where its first member is', () => {
    const out = groupNotesByPrefix([
      n('a', 'Idée'),
      n('b', 'Anna · 1'),
      n('c', 'Zoé · 1'),
      n('d', 'Anna · 2'),
      n('e', 'Notes libres'),
      n('f', 'Zoé · 2'),
      n('g', 'Anna · 3'),
    ])
    expect(
      out.map((e) =>
        e.kind === 'note' ? e.note.id : `[${e.label}:${e.members.map((m) => m.note.id).join('')}]`,
      ),
    ).toEqual(['a', '[Anna:bdg]', '[Zoé:cf]', 'e'])
    expect(countEntryNotes(out)).toBe(7)
  })

  it('leaves a title without separator alone even if it equals a prefix', () => {
    const out = groupNotesByPrefix([n('1', 'Julien'), n('2', 'Julien · A'), n('3', 'Julien · B')])
    expect(out.map((e) => e.kind)).toEqual(['note', 'group'])
  })

  it('groups only one level', () => {
    const out = groupNotesByPrefix([n('1', 'A · B · C'), n('2', 'A · B · D')])
    const g = out[0]
    if (g.kind !== 'group') throw new Error('expected a group')
    expect(g.members.map((m) => m.childTitle)).toEqual(['B · C', 'B · D'])
  })

  it('groups Persian titles separated by « · »', () => {
    const out = groupNotesByPrefix([
      n('1', 'علی رضایی · جلسه ۱ · مسیرهای شغلی'),
      n('2', 'علی رضایی · جلسه ۲ · ارزش‌ها'),
      n('3', 'مریم · جلسه ۱'),
    ])
    expect(out).toHaveLength(2)
    const g = out[0]
    if (g.kind !== 'group') throw new Error('expected a group')
    expect(g.label).toBe('علی رضایی')
    expect(g.members.map((m) => m.childTitle)).toEqual([
      'جلسه ۱ · مسیرهای شغلی',
      'جلسه ۲ · ارزش‌ها',
    ])
    expect(out[1].kind).toBe('note')
  })

  it('returns nothing for no notes', () => {
    expect(groupNotesByPrefix([])).toEqual([])
  })
})
