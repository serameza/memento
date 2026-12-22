/** No entry animation: it showed the light background for a split second in dark mode. */
export default function MainTemplate({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background text-foreground">{children}</div>
  )
}
