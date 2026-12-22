'use client'

import { useState, useEffect, useRef } from 'react'
import { updateAISettings } from '@/app/actions/ai-settings'
import { updateUserSettings } from '@/app/actions/user-settings'
import { useLanguage } from '@/lib/i18n'
import { toast } from 'sonner'
import { persistThemePreference, normalizeThemeId, type ThemeId } from '@/lib/apply-document-theme'
import { applyAccentPalette, accentColors } from '@/lib/theme/accent-palette'
import { applyNoteFontClass, normalizeNoteFont, type NoteFontId } from '@/lib/theme/note-font'
import {
  NOTES_LAYOUT_STORAGE_KEY,
  parseNotesLayoutMode,
  setNotesLayoutPreference,
} from '@/lib/notes-view-preference'
import { isClassicLayoutMode, type NotesClassicLayoutMode } from '@/components/notes-list-views'
import { cn } from '@/lib/utils'
import { Check } from 'lucide-react'
import {
  SettingsCard,
  SettingsGroup,
  SettingsRow,
  SettingsSelect,
} from '@/components/settings/settings-rows'
import { NOTEBOOK_HUES } from '@/lib/theme/notebook-colors'
import { ThemePreview } from './theme-preview'

const PRESET_COLORS = [
  { name: 'Warm Earth', value: '#A47148' },
  { name: 'Sage', value: '#4E594A' },
  { name: 'Terracotta', value: '#B1523E' },
  { name: 'Iron', value: '#4A5568' },
  { name: 'Charcoal', value: '#1E293B' },
  { name: 'Slate', value: '#475569' },
  { name: 'Olive', value: '#7C8363' },
  { name: 'Wine', value: '#722F37' },
]

/** Same stacks as `--note-font` in app/globals.css, for the tiles and the preview. */
const FONT_STACKS: Record<NoteFontId, string> = {
  inter: 'var(--font-inter), ui-sans-serif, system-ui, sans-serif',
  literata: "var(--font-literata), Georgia, 'Times New Roman', serif",
  atkinson: 'var(--font-atkinson), var(--font-inter), ui-sans-serif, system-ui, sans-serif',
  system: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  jetbrains: 'var(--font-jetbrains-mono), ui-monospace, monospace',
}

const FONT_SIZE_PX: Record<string, number> = { small: 14, medium: 16, large: 18, 'extra-large': 20 }

interface AppearanceSettingsClientProps {
  initialFontSize: string
  initialTheme: string
  initialFontFamily?: string
  initialAccentColor?: string
}

export function AppearanceSettingsClient({
  initialFontSize,
  initialTheme,
  initialFontFamily = 'inter',
  initialAccentColor = '#A47148',
}: AppearanceSettingsClientProps) {
  const { t } = useLanguage()
  const [theme, setTheme] = useState<ThemeId>(normalizeThemeId(initialTheme))
  const [fontSize, setFontSize] = useState(initialFontSize || 'medium')
  const [fontFamily, setFontFamily] = useState<NoteFontId>(normalizeNoteFont(initialFontFamily))
  const [accentColor, setAccentColor] = useState(initialAccentColor)
  const { light: appliedAccent, shiftedFromAi: accentShiftedFromAi } = accentColors(accentColor)
  const accentSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [notesLayout, setNotesLayout] = useState<NotesClassicLayoutMode>('list')

  useEffect(() => {
    const stored = parseNotesLayoutMode(localStorage.getItem(NOTES_LAYOUT_STORAGE_KEY))
    setNotesLayout(isClassicLayoutMode(stored) ? stored : 'list')
  }, [])

  useEffect(() => {
    document.documentElement.style.setProperty('--color-brand-accent', accentColor)
  }, [accentColor])

  const handleAccentColorChange = async (color: string) => {
    setAccentColor(color)
    document.documentElement.style.setProperty('--color-brand-accent', color)
    applyAccentPalette(color)
    localStorage.setItem('accent-color', color)
    // The colour picker fires on every move: save once the user settles.
    if (accentSaveTimer.current) clearTimeout(accentSaveTimer.current)
    accentSaveTimer.current = setTimeout(() => {
      void updateUserSettings({ accentColor: color })
    }, 400)
  }

  const handleThemeChange = async (value: string) => {
    const next = normalizeThemeId(value)
    setTheme(next)
    persistThemePreference(next)
    await updateUserSettings({ theme: next })
    toast.success(t('settings.settingsSaved'))
  }

  const handleFontSizeChange = async (value: string) => {
    setFontSize(value)
    document.documentElement.style.setProperty('--user-font-size', `${FONT_SIZE_PX[value] ?? 16}px`)
    await updateAISettings({ fontSize: value as any })
    toast.success(t('settings.settingsSaved'))
  }

  const handleFontFamilyChange = async (value: string) => {
    const font = normalizeNoteFont(value)
    setFontFamily(font)
    localStorage.setItem('font-family', font)
    applyNoteFontClass(document.documentElement, font)
    await updateAISettings({ fontFamily: font })
    toast.success(t('settings.settingsSaved'))
  }

  const handleNotesLayoutChange = (value: string) => {
    const layout = value === 'grid' ? 'grid' : value === 'table' ? 'table' : 'list'
    setNotesLayout(layout)
    setNotesLayoutPreference(layout)
    window.dispatchEvent(new CustomEvent('memento-notes-layout-change', { detail: { layout } }))
    toast.success(t('settings.settingsSaved'))
  }

  const SelectRow = ({
    id,
    title,
    description,
    value,
    options,
    onChange,
  }: {
    id: string
    title: string
    description: string
    value: string
    options: { value: string; label: string }[]
    onChange: (v: string) => void
  }) => (
    <SettingsRow
      label={title}
      description={description}
      htmlFor={id}
      stack
      control={
        <SettingsSelect id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </SettingsSelect>
      }
    />
  )

  // Four backgrounds, independent of the accent; "Auto" follows the system.
  const themeOptions: { value: ThemeId; label: string }[] = [
    { value: 'light', label: t('settings.themePaper') },
    { value: 'white', label: t('settings.themeWhite') },
    { value: 'dark', label: t('settings.themeDarkWarm') },
    { value: 'black', label: t('settings.themeBlack') },
    { value: 'auto', label: t('settings.themeSystem') },
  ]

  const fontOptions: { value: NoteFontId; label: string }[] = [
    { value: 'inter', label: t('appearance.fontInterDefault') },
    { value: 'literata', label: t('appearance.fontLiterata') },
    { value: 'atkinson', label: t('appearance.fontAtkinson') },
    { value: 'system', label: t('appearance.fontSystem') },
    { value: 'jetbrains', label: t('appearance.fontJetBrainsMono') },
  ]

  const isActiveAccent = (value: string) => accentColor.toLowerCase() === value.toLowerCase()
  const accentPair = accentColors(accentColor)
  const previewSize = FONT_SIZE_PX[fontSize] ?? 16

  return (
    <div className="space-y-12">
      {/* ── Background: four mini captures + Auto ── */}
      <SettingsGroup
        bare
        title={t('appViews.settings.appearance.backgroundGroup')}
        description={t('appViews.settings.appearance.backgroundDesc')}
      >
        <div
          role="radiogroup"
          aria-label={t('settings.theme')}
          className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 lg:grid-cols-5"
        >
          {themeOptions.map((opt) => {
            const active = theme === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleThemeChange(opt.value)}
                className="group flex flex-col gap-2 rounded-xl text-start focus-visible:outline-none"
              >
                <span
                  className={cn(
                    'block w-full rounded-xl transition-shadow duration-150 ease-out motion-reduce:transition-none group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-background',
                    active
                      ? 'ring-2 ring-primary ring-offset-2 ring-offset-background'
                      : 'ring-1 ring-border group-hover:shadow-warm group-hover:ring-foreground/25',
                  )}
                >
                  <ThemePreview
                    theme={opt.value}
                    accent={{ light: accentPair.light, dark: accentPair.dark }}
                  />
                </span>
                <span className="flex items-start gap-1.5 px-0.5">
                  <span
                    className={cn(
                      'text-[13px] leading-snug',
                      active
                        ? 'font-medium text-foreground'
                        : 'text-muted-foreground group-hover:text-foreground',
                    )}
                  >
                    {opt.label}
                  </span>
                  {active && (
                    <Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-foreground" />
                  )}
                </span>
              </button>
            )
          })}
        </div>
      </SettingsGroup>

      {/* ── Accent: swatches ── */}
      <SettingsGroup
        title={t('appearance.accentColorTitle')}
        description={
          <>
            <span className="block">{t('appearance.accentColorDescription')}</span>
            <span className="block">
              {t('appearance.accentAdjustedNote')}
              {accentShiftedFromAi ? ` ${t('appearance.accentShiftedFromAi')}` : ''}
            </span>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
          <div
            role="radiogroup"
            aria-label={t('appearance.accentColorTitle')}
            className="flex flex-wrap items-center gap-1.5 sm:gap-2"
          >
            {PRESET_COLORS.map((color) => {
              const active = isActiveAccent(color.value)
              return (
                <button
                  key={color.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={color.name}
                  title={color.name}
                  onClick={() => handleAccentColorChange(color.value)}
                  className={cn(
                    'flex size-8 items-center justify-center rounded-full transition-shadow sm:size-9 duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
                    active
                      ? 'ring-2 ring-primary ring-offset-2 ring-offset-card'
                      : 'hover:ring-1 hover:ring-border hover:ring-offset-2 hover:ring-offset-card',
                  )}
                >
                  {/* Shown as applied: lightness adjusted for contrast (lib/theme/accent-palette.ts). */}
                  <span
                    className="flex size-7 items-center justify-center rounded-full sm:size-8"
                    style={{ backgroundColor: accentColors(color.value).light }}
                  >
                    {active && (
                      <Check
                        aria-hidden
                        className="size-4"
                        style={{ color: accentColors(color.value).lightForeground }}
                      />
                    )}
                  </span>
                </button>
              )
            })}
          </div>
          <span aria-hidden className="hidden h-6 w-px bg-border sm:block" />
          <label className="relative inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-border px-3.5 text-[13px] font-medium text-foreground transition-colors duration-150 hover:bg-accent focus-within:ring-2 focus-within:ring-ring">
            <input
              type="color"
              value={accentColor}
              onChange={(e) => handleAccentColorChange(e.target.value)}
              className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
              aria-label={t('appearance.customAccent')}
            />
            <span
              aria-hidden
              className="size-3.5 rounded-full"
              style={{ backgroundColor: appliedAccent }}
            />
            {t('appearance.customAccent')}
          </label>
          <code dir="ltr" className="ms-auto font-mono text-xs text-muted-foreground">
            {appliedAccent}
          </code>
        </div>
      </SettingsGroup>

      {/* ── Notes font: tiles + live preview, then size and view ── */}
      <SettingsGroup
        bare
        title={t('appViews.settings.appearance.fontGroup')}
        description={t('appViews.settings.appearance.fontDesc')}
      >
        <div
          role="radiogroup"
          aria-label={t('appearance.fontFamilyLabel')}
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5"
        >
          {fontOptions.map((opt) => {
            const active = fontFamily === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleFontFamilyChange(opt.value)}
                className={cn(
                  'flex flex-col items-start gap-2 rounded-2xl border bg-card px-3.5 pb-3 pt-3.5 text-start transition-[border-color,box-shadow] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
                  active
                    ? 'border-primary shadow-[inset_0_0_0_1px_var(--primary)]'
                    : 'border-border hover:shadow-warm',
                )}
              >
                <span
                  aria-hidden
                  className="text-[28px] leading-none text-foreground"
                  style={{ fontFamily: FONT_STACKS[opt.value] }}
                >
                  Aa
                </span>
                <span
                  className={cn(
                    'text-[13px] leading-snug',
                    active ? 'font-medium text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {opt.label}
                </span>
              </button>
            )
          })}
        </div>

        <figure className="mt-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
          <figcaption className="flex items-center gap-2 text-xs text-muted-foreground">
            <span
              aria-hidden
              className="size-2 rounded-[3px]"
              style={{ background: NOTEBOOK_HUES[0].solid }}
            />
            {t('appViews.settings.appearance.previewLabel')}
          </figcaption>
          <p className="mt-3 font-serif text-[26px] font-normal leading-[1.15] tracking-[-0.01em] text-foreground">
            {t('appViews.settings.appearance.previewTitle')}
          </p>
          <p
            className="mt-2.5 leading-relaxed text-body-ink"
            style={{ fontFamily: FONT_STACKS[fontFamily], fontSize: `${previewSize}px` }}
          >
            {t('appViews.settings.appearance.previewBody')}
          </p>
        </figure>

        <SettingsCard className="mt-4">
          <SelectRow
            id="appearance-font-size"
            title={t('profile.fontSize')}
            description={t('profile.fontSizeDescription')}
            value={fontSize}
            options={[
              { value: 'small', label: t('profile.fontSizeSmall') },
              { value: 'medium', label: t('profile.fontSizeMedium') },
              { value: 'large', label: t('profile.fontSizeLarge') },
              { value: 'extra-large', label: t('profile.fontSizeExtraLarge') },
            ]}
            onChange={handleFontSizeChange}
          />

          <SelectRow
            id="appearance-notes-view"
            title={t('settings.notesViewLabel')}
            description={t('settings.notesViewDescription')}
            value={notesLayout === 'grid' ? 'masonry' : notesLayout === 'table' ? 'table' : 'list'}
            options={[
              { value: 'masonry', label: t('settings.notesViewMasonry') },
              { value: 'list', label: t('settings.notesViewList') },
              { value: 'table', label: t('settings.notesViewTable') },
            ]}
            onChange={(v) =>
              handleNotesLayoutChange(v === 'masonry' ? 'grid' : v === 'table' ? 'table' : 'list')
            }
          />
        </SettingsCard>
      </SettingsGroup>
    </div>
  )
}
