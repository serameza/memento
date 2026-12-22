/**
 * Readability check of a validated demo, run before it is shown to readers.
 *
 *  - every diagram has 2–10 nodes with short labels (more is unreadable on a phone);
 *  - at the END of each act every element of the active scene is visible (a diagram that
 *    stops half drawn, or an arrow into nothing, is a bug) — when the model forgot to close
 *    the act, a final « show everything » is added to its last step: only the model's own
 *    elements are revealed, nothing is invented;
 *  - a chart/diagram panel the model did not feed with real content has already been dropped
 *    by normalize, so nothing fake can survive here.
 *
 * Returns the (possibly repaired) demo, or null when it cannot be made readable.
 */
import { resolveInteractiveDemo } from './resolve'
import { collectSceneElementIds } from './validate'
import type { DemoScene, InteractiveDemoV1 } from './types'

const SCENE_LIMITS = {
  minNodes: 2,
  maxNodes: 10,
  maxLabelChars: 90,
} as const

function sceneReadable(scene: DemoScene): boolean {
  for (const panel of scene.panels) {
    if (panel.type === 'svg-scene') {
      const n = panel.payload.nodes.length
      if (n < SCENE_LIMITS.minNodes || n > SCENE_LIMITS.maxNodes) return false
      const ids = new Set(panel.payload.nodes.map((x) => x.id))
      for (const node of panel.payload.nodes) {
        if ((node.label ?? '').replace(/\$[^$]*\$/g, 'xxx').length > SCENE_LIMITS.maxLabelChars)
          return false
      }
      for (const e of panel.payload.edges ?? []) {
        if (!ids.has(e.from) || !ids.has(e.to)) return false
      }
    }
    if (panel.type === 'chart') {
      if (panel.payload.series.some((s) => s.values.length < 2)) return false
    }
  }
  return true
}

export function repairDemoScenes(demo: InteractiveDemoV1): InteractiveDemoV1 | null {
  if (!sceneReadable(demo.scene)) return null
  for (const act of demo.acts) if (act.scene && !sceneReadable(act.scene)) return null

  const resolved = resolveInteractiveDemo(demo)
  let scene = demo.scene
  const acts = demo.acts.map((act, i) => {
    if (act.scene) scene = act.scene
    const final = resolved.acts[i]?.final
    if (!final) return act
    const { ids } = collectSceneElementIds(scene)
    const missing = [...ids].filter((id) => !(id in final.revealed))
    if (missing.length === 0) return act
    const steps = act.steps.map((st, si) =>
      si === act.steps.length - 1
        ? { ...st, reveal: [...(st.reveal ?? []), { ids: ['*'], scope: 'act' as const }] }
        : st,
    )
    return { ...act, steps }
  })
  return { ...demo, acts }
}
