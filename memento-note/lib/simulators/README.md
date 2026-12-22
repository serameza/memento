# Interactive simulators (plugins)

A library of teaching simulators for **interactive pages** (`/p/{slug}`). The AI never writes a
simulation: it **picks** a simulator from this list and **configures** it (`preset` = values from
the note), or uses `generic-formula` when none matches the subject.

## Available simulators

| `simId`             | Family | Subject                                                    | Interaction                                         |
| ------------------- | ------ | ---------------------------------------------------------- | --------------------------------------------------- |
| `carnot-cycle`      | `sim`  | Carnot refrigerator / heat pump / engine (2nd law)         | T_c, T_h, Q_c sliders → COP, η, W min, Q_h live     |
| `carnot-cycle-anim` | `anim` | Animated Carnot cycle (piston + live P–V diagram, 5 steps) | Play / Pause / Step / Reset / speed, with narration |
| `generic-formula`   | `sim`  | Any numeric relation y = f(parameters)                     | AI-defined sliders, safe expressions (no `eval`)    |

There are two plugin families: `sim` (parameter sliders, live computation) and `anim` (a
hand-coded animated scene driven by the Play/Step player, narrated by beats). The AI selects both
with the same `{ "type": "sim" }` block.

## How the AI uses them

1. The section generation prompt injects `catalogForPrompt(lang)` (index.ts): id, summary,
   keywords and bounds of each simulator.
2. When the note matches (`keywords`), the AI emits
   `{ "type": "sim", "sim": { "simId": "carnot-cycle", "preset": { "t_hot": 300 } } }`.
3. `validateInteractivePage` checks that `simId` is known, the preset is within bounds and
   `compute(preset)` is finite; otherwise the block is rejected (sent back to the model, or
   fallback).

## Adding a plugin

For a **`sim`** (sliders):

1. **`lib/simulators/<id>.ts`**: implement `SimulatorPlugin` (`family: 'sim'`): `id`,
   `title`/`summary` in fr and en (the summary drives AI matching), `keywords`, `params` (sliders:
   bounds, step, default, unit, intent), `outputs` (KaTeX symbol, unit) and a **pure,
   deterministic** `compute(env)`.
2. **`lib/simulators/index.ts`**: add it to `REGISTRY`.
3. **`components/simulators/<id>-view.tsx`**: the view (props: `preset`, `title`, `disclaimer`,
   `lang`). Reuse `SimSlider` / `SimOutputCard` / `SimHeading` / `SimKaTeX` from
   `sim-controls.tsx`.
4. **`components/simulators/index.ts`**: register it in `SIMULATOR_VIEWS`.
5. Check that `compute` is finite with the default values and run `npx tsc --noEmit`.

For an **`anim`** (Play/Step scene):

1. **`lib/simulators/<id>.ts`**: implement `AnimPlugin` (`family: 'anim'`): `id`,
   `title`/`summary` in fr and en, `keywords`, `disclaimer?`, `beats` (fr and en narration per
   step, inline KaTeX `$…$` in `speak`).
2. **`lib/simulators/index.ts`**: add it to `REGISTRY`.
3. **`components/simulators/<id>-anim-view.tsx`**: an SVG/React scene driven by `step` (props:
   `step`, `lang`). CSS transitions on `transform`/`opacity` only. The controls
   (Play/Pause/Step/Reset/speed, narration panel, Space/←/→/R keys) come from `AnimPlayerShell`:
   do not rewrite them.
4. **`components/simulators/index.ts`**: register it in `ANIM_VIEWS`.
5. Check that every `step` renders a consistent state (including the final state without JS) and
   run `npx tsc --noEmit`.

Rules: no hard-coded colours (intents and `--pp-*` tokens), fr and en labels in the plugin, all
computation in `compute` or in the coded scene (never model logic), and a readable state without
JavaScript (server rendering).
