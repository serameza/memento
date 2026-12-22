import { AdminSidebar, AdminMobileBar } from '@/components/admin-sidebar'
import { AppUiScope } from '@/components/app-ui-scope'

// Auth is enforced solely by middleware (auth.config.ts → authorized callback).
// Links between admin and app are plain <a> (full reload) to avoid React error #310 on transitions
// between route groups (Next.js 16, React #33580).
// Sidebar on the frame, active view in a floating canvas; `.app-ui` carries the design tokens.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-ui flex h-screen overflow-hidden bg-shell text-foreground">
      <AppUiScope />
      <AdminSidebar />
      <main
        id="admin-content"
        className="app-canvas relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto scroll-smooth bg-background md:my-2 md:me-2 md:rounded-2xl md:border md:border-canvas-border md:shadow-canvas"
      >
        <AdminMobileBar />
        {children}
      </main>
    </div>
  )
}
