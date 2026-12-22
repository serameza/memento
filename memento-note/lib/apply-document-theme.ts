/**
 * Values stored in User.theme and localStorage `theme-preference`, and the single place that applies
 * them to the DOM.
 *
 * Four backgrounds, independent of the accent colour: `light` (paper, default), `white`, `dark`
 * (warm), `black`; `auto` follows the system (paper or warm dark). Older named palettes are mapped
 * to the closest background.
 */
const THEME_IDS = ['auto', 'light', 'white', 'dark', 'black'] as const

export type ThemeId = (typeof THEME_IDS)[number]

/** Retired palettes → closest background (existing accounts, localStorage and cookies). */
const LEGACY_THEMES: Record<string, ThemeId> = {
  slate: 'light',
  sepia: 'light',
  sand: 'light',
  sunset: 'light',
  rose: 'light',
  green: 'light',
  blue: 'white',
  ocean: 'white',
  lavender: 'white',
  midnight: 'dark',
}

function isThemeId(value: string | null | undefined): value is ThemeId {
  return value !== undefined && value !== null && (THEME_IDS as readonly string[]).includes(value)
}

export function normalizeThemeId(raw: string | null | undefined): ThemeId {
  if (!raw) return 'auto'
  if (isThemeId(raw)) return raw
  return LEGACY_THEMES[raw] ?? 'auto'
}

/** Whether the theme renders dark (`auto` asks the system). */
export function isDarkTheme(theme: ThemeId, prefersDark: boolean): boolean {
  return theme === 'dark' || theme === 'black' || (theme === 'auto' && prefersDark)
}

/** `data-theme` value for the backgrounds that are not the default Papier / Sombre chaud. */
export function dataThemeFor(theme: ThemeId): 'white' | 'black' | null {
  return theme === 'white' || theme === 'black' ? theme : null
}

/** Cookie read by the server layout to avoid a light flash on route changes. */
export const THEME_COOKIE_NAME = 'memento-theme'

/**
 * Applies the theme to `<html>`: `class="dark"` and/or `data-theme`.
 * `dark` is never removed before being set again, which would flash light for one frame on every
 * navigation or ThemeInitializer re-render.
 */
export function applyDocumentTheme(theme: string): void {
  if (typeof document === 'undefined') return

  const t = normalizeThemeId(theme)
  const root = document.documentElement
  const wantsDark = isDarkTheme(t, window.matchMedia('(prefers-color-scheme: dark)').matches)

  if (wantsDark) root.classList.add('dark')
  else root.classList.remove('dark')

  try {
    root.style.colorScheme = wantsDark ? 'dark' : 'light'
  } catch {
    // color-scheme only affects native controls
  }

  const dataTheme = dataThemeFor(t)
  if (dataTheme) root.setAttribute('data-theme', dataTheme)
  else root.removeAttribute('data-theme')

  root.dataset.appliedTheme = t
}

/** Stores the theme (localStorage and cookie) so that the server knows about dark mode. */
export function persistThemePreference(theme: string): void {
  const t = normalizeThemeId(theme)
  // Keeps the account theme read by the boot script in step with a change made on this page.
  document.documentElement.setAttribute('data-server-theme', t)
  try {
    localStorage.setItem('theme-preference', t)
  } catch {
    // storage may be blocked (private mode)
  }
  try {
    // one year, read by the root layout through cookies()
    document.cookie = `${THEME_COOKIE_NAME}=${encodeURIComponent(t)}; path=/; max-age=31536000; SameSite=Lax`
  } catch {
    // cookies may be blocked
  }
  applyDocumentTheme(t)
}
