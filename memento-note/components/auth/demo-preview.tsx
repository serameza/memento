import type { SupportedLanguage } from '@/lib/i18n/languages'

/** Id of the form with the start button: the picture sends it too. */
export const DEMO_START_FORM = 'demo-start'

/**
 * Beside the start button of the demo: the page that it opens, captured in each language. A click on it
 * starts the demo; keyboards and screen readers have the real button.
 */
export function DemoPreview({ language }: { language: SupportedLanguage }) {
  const picture = `/demo/welcome/${language}`
  return (
    <button
      type="submit"
      form={DEMO_START_FORM}
      tabIndex={-1}
      aria-hidden
      className="block w-full overflow-hidden rounded-xl border border-canvas-border shadow-canvas lg:h-full"
    >
      <picture>
        <source media="(min-width: 40rem)" srcSet={`${picture}.webp`} width={1560} height={1590} />
        <img
          src={`${picture}-phone.webp`}
          alt=""
          width={780}
          height={1520}
          fetchPriority="high"
          className="h-auto w-full lg:h-full lg:object-cover lg:object-left-top lg:rtl:object-right-top"
        />
      </picture>
    </button>
  )
}
