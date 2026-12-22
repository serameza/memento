import type { BoardTranslate } from './board-language'

const FLAVORS = ['waveFlavorVariation', 'waveFlavorAnalogy', 'waveFlavorDisruption']

/** Nine blank ideas, three per wave, for when the model's answer cannot be read. */
export function fallbackIdeas(notes: { id: string }[], t: BoardTranslate) {
  return Array.from({ length: 9 }, (_, i) => {
    const wave = Math.floor(i / 3) + 1
    const note = notes[i % notes.length]
    return {
      wave,
      title: `${t(`brainstorm.${FLAVORS[wave - 1]}`)} ${'ABC'[i % 3]}`,
      noteRefs: [
        {
          noteId: note?.id ?? null,
          relation: 'extends',
          explanation: note ? '' : t('brainstorm.noNoteLink'),
        },
      ],
    }
  })
}
