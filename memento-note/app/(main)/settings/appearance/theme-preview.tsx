import { NOTEBOOK_HUES } from '@/lib/theme/notebook-colors'
import { cn } from '@/lib/utils'

/**
 * Mini screenshots of the four backgrounds (Settings → Appearance), drawn in CSS.
 * The colours mirror the « Memento UI 2026 » tokens of each background in app/globals.css
 * (.app-ui, [data-theme='white'], .dark, [data-theme='black'].dark). They are literal on purpose:
 * a preview must show its background whatever the background currently applied.
 */
type Swatch = {
  shell: string
  canvas: string
  card: string
  border: string
  ink: string
  line: string
  dark: boolean
}

type PreviewThemeId = 'light' | 'white' | 'dark' | 'black'

const SWATCHES: Record<PreviewThemeId, Swatch> = {
  light: {
    shell: '#F2EEE8',
    canvas: '#FCFAF7',
    card: '#FFFFFF',
    border: '#E8E2D9',
    ink: '#1C1A17',
    line: '#DDD5CA',
    dark: false,
  },
  white: {
    shell: '#F4F4F3',
    canvas: '#FDFDFC',
    card: '#FFFFFF',
    border: '#E7E7E5',
    ink: '#1C1A17',
    line: '#DEDEDB',
    dark: false,
  },
  dark: {
    shell: '#131210',
    canvas: '#1B1A18',
    card: '#22211E',
    border: '#302E2A',
    ink: '#ECE8E1',
    line: '#3B3833',
    dark: true,
  },
  black: {
    shell: '#0A0A0C',
    canvas: '#111113',
    card: '#17171A',
    border: '#26262A',
    ink: '#EDEDED',
    line: '#2E2E33',
    dark: true,
  },
}

const HUES = [NOTEBOOK_HUES[0], NOTEBOOK_HUES[1], NOTEBOOK_HUES[2]]

function Capture({
  theme,
  accent,
  className,
}: {
  theme: PreviewThemeId
  accent: { light: string; dark: string }
  className?: string
}) {
  const s = SWATCHES[theme]
  const accentColor = s.dark ? accent.dark : accent.light
  return (
    <div aria-hidden className={cn('absolute inset-0', className)} style={{ background: s.shell }}>
      {/* Sidebar strip */}
      <div className="absolute inset-y-0 start-0 flex w-[27%] flex-col gap-[7%] px-[5%] pt-[9%]">
        <div className="flex items-center gap-[10%]">
          <span className="size-[9px] shrink-0 rounded-[3px]" style={{ background: s.ink }} />
          <span
            className="h-[4px] w-[55%] rounded-full"
            style={{ background: s.ink, opacity: 0.55 }}
          />
        </div>
        <span
          className="h-[9px] w-full rounded-[3px] border"
          style={{ background: s.card, borderColor: s.border }}
        />
        <div className="flex flex-col gap-[5px]">
          {[70, 52].map((w, i) => (
            <span
              key={i}
              className="h-[3px] rounded-full"
              style={{ width: `${w}%`, background: s.ink, opacity: i === 0 ? 0.5 : 0.22 }}
            />
          ))}
        </div>
        <div className="flex flex-col gap-[5px]">
          {HUES.map((h, i) => (
            <span key={h.key} className="flex items-center gap-[8%]">
              <span
                className="size-[5px] shrink-0 rounded-[1.5px]"
                style={{ background: h.solid }}
              />
              <span
                className="h-[3px] rounded-full"
                style={{ width: `${[58, 44, 66][i]}%`, background: s.ink, opacity: 0.22 }}
              />
            </span>
          ))}
        </div>
      </div>

      {/* Canvas */}
      <div
        className="absolute bottom-[6%] end-[4%] start-[29%] top-[6%] overflow-hidden rounded-[6px] border px-[7%] pt-[9%]"
        style={{ background: s.canvas, borderColor: s.border }}
      >
        <span
          className="block h-[7px] w-[58%] rounded-full"
          style={{ background: s.ink, opacity: 0.85 }}
        />
        <span
          className="mt-[6%] block h-[3px] w-[86%] rounded-full"
          style={{ background: s.line }}
        />
        <span
          className="mt-[4%] block h-[3px] w-[70%] rounded-full"
          style={{ background: s.line }}
        />
        <div
          className="mt-[9%] flex items-center gap-[6%] rounded-[4px] border p-[5%]"
          style={{ background: s.card, borderColor: s.border }}
        >
          <span
            className="h-[16px] w-[30%] shrink-0 rounded-[3px]"
            style={{
              background: s.dark ? HUES[0].softDark : HUES[0].soft,
              boxShadow: `inset -6px -4px 0 0 ${HUES[0].mid}`,
            }}
          />
          <span className="flex flex-1 flex-col gap-[4px]">
            <span
              className="h-[3px] w-[80%] rounded-full"
              style={{ background: s.ink, opacity: 0.5 }}
            />
            <span className="h-[3px] w-[55%] rounded-full" style={{ background: s.line }} />
          </span>
          <span
            className="h-[7px] w-[16%] shrink-0 rounded-full"
            style={{ background: accentColor }}
          />
        </div>
      </div>
    </div>
  )
}

/** One background, or « auto »: Papier and Sombre chaud cut on the diagonal. */
export function ThemePreview({
  theme,
  accent,
}: {
  theme: PreviewThemeId | 'auto'
  accent: { light: string; dark: string }
}) {
  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl">
      {theme === 'auto' ? (
        <>
          <Capture theme="light" accent={accent} />
          <Capture
            theme="dark"
            accent={accent}
            className="[clip-path:polygon(100%_0,100%_100%,0_100%)]"
          />
        </>
      ) : (
        <Capture theme={theme} accent={accent} />
      )}
    </div>
  )
}
