/**
 * Reads a number the way a person wrote it: « 40 % », « 0,4 », « 1 250 », « −3 ».
 * Returns null when the text is not (only) a number with an optional unit — never a guess.
 */
const NUM_RE = /^\s*([-+−]?\d[\d\s  ]*(?:[.,]\d+)?)\s*(%|[A-Za-zµΩ°€$£/²³]{0,8})?\s*$/

type LooseNumber = { value: number; unit?: string }

export function parseLooseNumber(v: unknown): LooseNumber | null {
  if (typeof v === 'number') return Number.isFinite(v) ? { value: v } : null
  if (typeof v !== 'string') return null
  const m = v.match(NUM_RE)
  if (!m) return null
  const cleaned = m[1]
    .replace(/[\s  ]/g, '')
    .replace('−', '-')
    .replace(',', '.')
  const value = Number(cleaned)
  if (!Number.isFinite(value)) return null
  const unit = m[2]?.trim()
  return unit ? { value, unit } : { value }
}
