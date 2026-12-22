interface StaticChart {
  title?: string
  rows: { label: string; value: number }[]
}

/** Same input formats as components/note-chart.tsx (JSON, or "type / title / label: value" lines). */
export function parseChartCode(code: string): StaticChart | null {
  const src = (code || '').trim()
  if (!src) return null
  try {
    const parsed = JSON.parse(src)
    if (parsed && Array.isArray(parsed.data)) {
      const rows = parsed.data
        .map((d: { label?: unknown; value?: unknown }) => ({
          label: String(d?.label ?? '').trim(),
          value: Number(d?.value),
        }))
        .filter((r: { label: string; value: number }) => r.label && Number.isFinite(r.value))
      if (rows.length)
        return { title: typeof parsed.title === 'string' ? parsed.title : undefined, rows }
    }
  } catch {
    /* simple format below */
  }
  const lines = src
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (!lines.length) return null
  const kinds = ['bar', 'horizontal-bar', 'line', 'area', 'pie', 'radar', 'funnel', 'gauge']
  let start = 0
  let title: string | undefined
  if (kinds.includes(lines[0].toLowerCase())) start = 1
  else if (!lines[0].includes(':') && !lines[0].includes('|')) {
    title = lines[0]
    start = 1
  }
  if (start === 1 && !title && lines[1] && !/[:|]/.test(lines[1])) {
    title = lines[1]
    start = 2
  }
  const rows: StaticChart['rows'] = []
  for (const line of lines.slice(start)) {
    const parts = line.split(/[:|]/)
    if (parts.length < 2) continue
    const value = parseFloat(parts[1].trim())
    if (Number.isFinite(value) && parts[0].trim()) rows.push({ label: parts[0].trim(), value })
  }
  return rows.length ? { title, rows } : null
}
