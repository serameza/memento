/** Memory Echo threshold: connections scoring below it are not offered. */
export const SEMANTIC_SIMILARITY_FLOOR = 0.6
export const SEMANTIC_SIMILARITY_FLOOR_DEMO = 0.5
/** Lower threshold for clipped and RTL (Persian, Arabic) notes: HTML noise lowers similarity. */
export const SEMANTIC_SIMILARITY_FLOOR_CLIP = 0.58

/** Ratio from 0 (threshold) to 1 (identical), to spread the display above the threshold. */
export function semanticProximityRatio(
  similarity: number,
  floor = SEMANTIC_SIMILARITY_FLOOR,
): number {
  const clamped = Math.max(floor, Math.min(1, similarity))
  if (floor >= 1) return 1
  return (clamped - floor) / (1 - floor)
}

/** Displayed proximity percentage (0–100), spread between the threshold and 100%. */
export function semanticProximityPercent(
  similarity: number,
  floor = SEMANTIC_SIMILARITY_FLOOR,
): number {
  return Math.round(semanticProximityRatio(similarity, floor) * 100)
}

/** Orbit radius: the closer the notes, the nearer the node is to the centre. */
export function semanticOrbitRadius(similarity: number, floor = SEMANTIC_SIMILARITY_FLOOR): number {
  const MIN_R = 34
  const MAX_R = 94
  const t = semanticProximityRatio(similarity, floor)
  return MAX_R - t * (MAX_R - MIN_R)
}
