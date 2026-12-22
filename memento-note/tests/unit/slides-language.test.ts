import { describe, expect, it } from 'vitest'
import { deckLanguage, isRtlLang } from '@/lib/slides/language'
import type { NoteSource } from '@/lib/ai/note-source'

const source = (text: string): NoteSource => ({
  text,
  images: [],
  wordCount: text.split(/\s+/).length,
  truncated: false,
})

const FR =
  'Réunion du 14 octobre avec la directrice de la relation client. Nous avons validé le budget de la mission, ' +
  'le planning en quatre phases et les prochaines étapes : envoyer la proposition détaillée avant vendredi, obtenir les accès ' +
  'à l’outil de ticketing et fixer le comité de pilotage toutes les deux semaines. Le délai moyen de réponse est de 52 heures ' +
  'et un tiers des tickets sont réouverts. La priorité est de réduire ce délai avant les soldes de janvier, sans changer d’outil ' +
  'cette année, puis de réévaluer la situation au deuxième trimestre avec la direction des systèmes d’information.'

describe('deckLanguage', () => {
  it('detects the notes’ language when none is stored', () => {
    expect(deckLanguage(source(FR), null)).toBe('fr')
    expect(
      deckLanguage(
        source(
          'Reunión con el cliente sobre los objetivos del proyecto, el calendario y el presupuesto.',
        ),
        null,
      ),
    ).toBe('es')
    expect(
      deckLanguage(
        source('جلسه با مشتری درباره اهداف پروژه و برنامه زمانی و بودجه برگزار شد'),
        null,
      ),
    ).toBe('fa')
  })

  it('overrides a stale stored language only on a long, unambiguous note', () => {
    expect(deckLanguage(source(FR), 'en')).toBe('fr')
    expect(deckLanguage(source('Point budget et planning.'), 'en')).toBe('en')
  })

  it('ignores money and math when detecting', () => {
    expect(deckLanguage(source(`${FR} Le forfait passe de $150 à $1,500 et $E=mc^2$.`), null)).toBe(
      'fr',
    )
  })
})

describe('isRtlLang', () => {
  it('knows right-to-left scripts', () => {
    expect(isRtlLang('fa')).toBe(true)
    expect(isRtlLang('ar-EG')).toBe(true)
    expect(isRtlLang('fr')).toBe(false)
  })
})
