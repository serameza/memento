'use client'

import { GENERIC_SIM_ID, getPlugin } from '@/lib/simulators'
import { ANIM_VIEWS, SIMULATOR_VIEWS } from '@/components/simulators'
import { AnimPlayerShell } from '@/components/simulators/anim-player-shell'
import { GenericFormulaView } from '@/components/simulators/generic-formula-view'
import { MathText } from '@/components/interactive-page/math-text'
import { usePageContext } from '@/components/interactive-page/page-context'
import type { SimBlock } from '@/lib/interactive-page'

/** Renders a `sim` block: catalog plugin (bespoke view) or generic formula with sliders. */
export function SimBlockView({ block }: { block: SimBlock; lang?: string }) {
  const { labels, lang } = usePageContext()
  const sim = block.sim
  const fr = lang.startsWith('fr')
  const plugin = sim.simId === GENERIC_SIM_ID ? null : getPlugin(sim.simId)
  const kindLabel = plugin?.family === 'anim' ? labels.animation : labels.simulation

  let title: string | undefined
  let body: React.ReactNode = null
  const unavailable = (
    <p className="ip-note">
      {plugin?.family === 'anim' ? labels.animation : labels.simulatorUnavailable} ({sim.simId})
    </p>
  )

  if (sim.simId === GENERIC_SIM_ID) {
    title = sim.title
    body = <GenericFormulaView sim={sim as Extract<typeof sim, { simId: 'generic-formula' }>} />
  } else {
    if (!plugin) return <div className="ip-figure">{unavailable}</div>
    title = sim.title || (fr ? plugin.title.fr : plugin.title.en)

    if (plugin.family === 'anim') {
      const AnimScene = ANIM_VIEWS[sim.simId]
      if (!AnimScene) return <div className="ip-figure">{unavailable}</div>
      body = (
        <AnimPlayerShell beats={plugin.beats} lang={lang} disclaimer={plugin.disclaimer}>
          {(stepIndex) => <AnimScene step={stepIndex} lang={lang} />}
        </AnimPlayerShell>
      )
    } else {
      const View = SIMULATOR_VIEWS[sim.simId]
      if (!View) return <div className="ip-figure">{unavailable}</div>
      const preset = (sim as { preset?: Record<string, number> }).preset
      body = <View preset={preset} title={title} disclaimer={sim.disclaimer} lang={lang} />
    }
  }

  return (
    <figure className="ip-figure ip-sim">
      <div className="ip-figure-head">
        {title ? <MathText as="h3" className="ip-figure-title" text={title} /> : <span />}
        <span className="ip-figure-kind">{kindLabel}</span>
      </div>
      {body}
      {block.caption ? (
        <MathText as="figcaption" className="ip-caption" text={block.caption} />
      ) : null}
    </figure>
  )
}
