import type { CSSProperties } from 'react'

/**
 * Geometry of the notebook / note tree, shared by notebook rows and note rows so that
 * a note's icon sits exactly under its notebook's label, and a sub-notebook's chevron
 * under its parent's folder.
 */
/** Indentation of one level, px. */
export const TREE_INDENT_PX = 18
/** Row padding before the chevron, px. */
export const TREE_PAD_PX = 2
/** Width of the chevron slot, px. */
export const TREE_CHEVRON_PX = 18
/** Folder icon size, px. */
export const TREE_FOLDER_PX = 16
/** Space between the folder and the label, px. */
export const TREE_FOLDER_GAP_PX = 6

/** Inline-start offset of a notebook's label at `level` (0 = top level). Notes under it start here. */
export function treeLabelStart(level: number): number {
  return (
    TREE_PAD_PX + level * TREE_INDENT_PX + TREE_CHEVRON_PX + TREE_FOLDER_PX + TREE_FOLDER_GAP_PX
  )
}

/** Inline-start offset of the vertical guide under the folder of the notebook at `level`. */
export function treeGuideStart(level: number): number {
  return TREE_PAD_PX + level * TREE_INDENT_PX + TREE_CHEVRON_PX + TREE_FOLDER_PX / 2
}

/** Sets the hue a tinted row reads (`--hue`). */
export function hueVars(solid: string): CSSProperties {
  return { ['--hue' as string]: solid }
}

/** Soft ground of the active / open row, tinted with the notebook's hue. */
export const HUE_TINT_CLASS =
  'bg-[color-mix(in_oklab,var(--hue)_14%,transparent)] dark:bg-[color-mix(in_oklab,var(--hue)_26%,transparent)]'
