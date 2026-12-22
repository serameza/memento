import type { PageSection } from '@/lib/interactive-page'

type PagePlanDemoKind =
  | 'none'
  | 'steps'
  | 'svg-scene'
  | 'chart'
  | 'heatmap-matrix'
  | 'simulation'
  | 'quiz'
  | 'flashcards'
  | 'exercise'
  | 'checklist'
  | 'timeline'

export type PagePlanSection = {
  title: string
  goal: string
  covers?: string[] | null
  demoKind: PagePlanDemoKind
  demoGoal?: string | null
}

export type PagePlan = {
  heroTitle: string
  heroSubtitle?: string
  overviewLead: string
  overviewCards?:
    | {
        badge: string
        title: string
        body: string
        intent?: string | null
      }[]
    | null
  sections: PagePlanSection[]
}

type GeneratePlanResponse =
  | { ok: true; plan: PagePlan; attempts: number }
  | {
      ok: false
      error: string
      reason?: string
      status?: number
    }

type GenerateSectionResponse =
  | { ok: true; section: PageSection; attempts: number }
  | { ok: false; error: string; status?: number }

async function postJson(
  body: Record<string, unknown>,
  timeoutMs = 58_000,
): Promise<{ res: Response; data: Record<string, never> } | { abortError: true }> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch('/api/ai/interactive-page', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const data = await res.json().catch(() => ({}))
    return { res, data }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { abortError: true }
    }
    throw err
  } finally {
    clearTimeout(timeout)
  }
}

/** Outline of the page, written by the model. */
export async function generateInteractivePagePlan(params: {
  content: string
  lang?: string
  noteId?: string
}): Promise<GeneratePlanResponse> {
  let out: Awaited<ReturnType<typeof postJson>>
  try {
    out = await postJson({ ...params, action: 'plan' })
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    }
  }
  if ('abortError' in out) {
    return { ok: false, error: 'timeout' }
  }
  const { res, data } = out as {
    res: Response

    data: any
  }
  if (!res.ok) {
    return {
      ok: false,
      error: data.error || `HTTP ${res.status}`,
      reason: data.reason,
      status: res.status,
    }
  }
  return { ok: true, plan: data.plan, attempts: data.attempts ?? 1 }
}

/** One section of the page, written by the model. */
export async function generateInteractivePageSection(params: {
  content: string
  lang?: string
  noteId?: string
  pageTitle: string
  sectionId: string
  section: PagePlanSection
  outline: PagePlanSection[]
  index: number
}): Promise<GenerateSectionResponse> {
  let out: Awaited<ReturnType<typeof postJson>>
  try {
    out = await postJson({ ...params, action: 'section' })
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    }
  }
  if ('abortError' in out) {
    return { ok: false, error: 'timeout' }
  }
  const { res, data } = out as {
    res: Response

    data: any
  }
  if (!res.ok) {
    return { ok: false, error: data.error || `HTTP ${res.status}`, status: res.status }
  }
  return { ok: true, section: data.section, attempts: data.attempts ?? 1 }
}
