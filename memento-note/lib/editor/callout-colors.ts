interface CalloutColors {
  bg: string
  border: string
}

const CALLOUT_COLOR_MAP: Record<string, CalloutColors> = {
  info: { bg: '#eff6ff', border: '#93c5fd' },
  warning: { bg: '#fffbeb', border: '#fcd34d' },
  tip: { bg: '#faf5ff', border: '#c4b5fd' },
  success: { bg: '#f0fdf4', border: '#86efac' },
  danger: { bg: '#fef2f2', border: '#fca5a5' },
}

export function getCalloutColors(type: string | null | undefined): CalloutColors {
  if (type && type in CALLOUT_COLOR_MAP) {
    return CALLOUT_COLOR_MAP[type]
  }
  return CALLOUT_COLOR_MAP.info
}
