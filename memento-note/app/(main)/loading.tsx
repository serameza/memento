export default function MainLoading() {
  return (
    <div
      className="flex min-h-full w-full flex-col bg-background"
      aria-busy="true"
      aria-live="polite"
    >
      {/* Quiet skeleton of a view: title, subtitle, a few hairline rows. */}
      <div className="px-4 pt-6 pb-6 md:px-10 md:pt-10 md:pb-8 motion-safe:animate-pulse">
        <div className="h-9 w-56 max-w-full rounded-md bg-muted" />
        <div className="mt-3 h-3.5 w-80 max-w-full rounded bg-muted" />
      </div>
      <div className="max-w-[760px] px-4 md:px-10 motion-safe:animate-pulse">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="border-t border-border py-4">
            <div className="h-4 rounded bg-muted" style={{ width: `${62 - i * 7}%` }} />
            <div className="mt-2 h-3 rounded bg-muted/70" style={{ width: `${84 - i * 5}%` }} />
          </div>
        ))}
      </div>
    </div>
  )
}
