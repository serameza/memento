'use client'

import React from 'react'
import { RefreshCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n'

interface Props {
  children: React.ReactNode
}

interface State {
  hasError: boolean
  error?: Error
}

function CanvasErrorFallback({ error }: { error?: Error }) {
  const { t } = useLanguage()
  return (
    <div
      role="alert"
      className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center"
    >
      <p className="font-serif text-[26px] leading-tight tracking-[-0.015em] text-foreground">
        {t('appViews.lab.errorTitle')}
      </p>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">{t('appViews.lab.errorBody')}</p>
      <Button onClick={() => window.location.reload()} variant="ink" className="mt-5 h-9 px-4">
        <RefreshCcw className="size-3.5" />
        {t('appViews.lab.reload')}
      </Button>
      {process.env.NODE_ENV === 'development' && error?.message && (
        <pre className="mt-6 max-w-full overflow-auto rounded-md bg-muted px-3 py-2 text-start font-mono text-xs text-muted-foreground">
          {error.message}
        </pre>
      )}
    </div>
  )
}

export class CanvasErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('[CanvasErrorBoundary] caught error:', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return <CanvasErrorFallback error={this.state.error} />
    }

    return this.props.children
  }
}
