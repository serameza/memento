'use client'

import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { NoteChart } from './note-chart'
import {
  suggestCharts,
  chartSuggestionToMarkdown,
  type ChartSuggestion,
  type SuggestChartsResponse,
} from '@/lib/ai/services/chart-suggestion.service'
import { BarChart3, X, Search, AlertCircle, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLanguage } from '@/lib/i18n'
import { parseChartData, generateChartSuggestions } from '@/lib/chart/parser'
import { useAiConsent } from '@/components/legal/ai-consent-provider'

// Chart type to color mapping for visual variety
const CHART_TYPE_COLORS: Record<string, string> = {
  bar: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  'horizontal-bar': 'bg-ai/10 text-ai border-ai/20',
  line: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  area: 'bg-teal-500/10 text-teal-600 border-teal-500/20',
  pie: 'bg-ai/10 text-ai border-ai/20',
  radar: 'bg-fuchsia-500/10 text-fuchsia-600 border-fuchsia-500/20',
  funnel: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  gauge: 'bg-rose-500/10 text-rose-600 border-rose-500/20',
}

interface ChartSuggestionsDialogProps {
  isOpen: boolean
  content: string
  selection: string | null
  noteId?: string
  onClose: () => void
  onSelectChart: (markdown: string) => void
}

export function ChartSuggestionsDialog({
  isOpen,
  content,
  selection,
  noteId,
  onClose,
  onSelectChart,
}: ChartSuggestionsDialogProps) {
  const { t } = useLanguage()
  const { requestAiConsent } = useAiConsent()
  const [response, setResponse] = useState<SuggestChartsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const requestIdRef = useRef(0)

  // On open: only the free local parser runs (no AI call).
  // The AI analysis is started explicitly by the user.
  useEffect(() => {
    requestIdRef.current++
    setLoading(false)
    setSelectedIndex(null)
    if (!isOpen) {
      setResponse(null)
      return
    }
    const textToParse = selection || content || ''
    const parsed = parseChartData(textToParse)
    // Same threshold as the fast path of suggestCharts().
    if (parsed.hasData && parsed.confidence > 0.3) {
      setResponse({
        suggestions: generateChartSuggestions(parsed.data, t),
        analyzedText: textToParse.substring(0, 200),
        detectedData: `${parsed.data.length} ${t('chart.dataPoints')}`,
        hasData: true,
      })
    } else {
      setResponse(null)
    }
    // Re-parse only when the dialog (re)opens: a paid AI result must not be wiped by a content change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  const handleAnalyzeWithAi = async () => {
    if (loading) return
    const consented = await requestAiConsent()
    if (!consented) return

    const requestId = ++requestIdRef.current
    setLoading(true)
    setSelectedIndex(null)
    try {
      const data = await suggestCharts({ content, selection, noteId })
      if (requestId !== requestIdRef.current) return
      setResponse(data)
    } catch (err) {
      if (requestId !== requestIdRef.current) return
      console.error('[ChartSuggestionsDialog] Error:', err)
      setResponse({
        suggestions: [],
        analyzedText: (selection || content || '').substring(0, 100),
        detectedData: '',
        hasData: false,
        error: t('general.error'),
      })
    } finally {
      if (requestId === requestIdRef.current) setLoading(false)
    }
  }

  // Handle keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
      if (e.key === 'ArrowRight' && response?.suggestions) {
        setSelectedIndex((i) => (i === null ? 0 : (i + 1) % response.suggestions.length))
      }
      if (e.key === 'ArrowLeft' && response?.suggestions) {
        setSelectedIndex((i) =>
          i === null ? 0 : i === 0 ? response.suggestions.length - 1 : i - 1,
        )
      }
      if (e.key === 'Enter' && selectedIndex !== null && response?.suggestions?.[selectedIndex]) {
        onSelectChart(chartSuggestionToMarkdown(response.suggestions[selectedIndex]))
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose, selectedIndex, response, onSelectChart])

  if (!isOpen) return null

  const textToAnalyze = selection || content
  const isAnalyzingSelection = !!selection
  const wordCount = textToAnalyze.split(/\s+/).length

  const handleSelectChart = (suggestion: ChartSuggestion) => {
    onSelectChart(chartSuggestionToMarkdown(suggestion))
    onClose()
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={onClose}
    >
      <div
        className="bg-background rounded-xl shadow-lg w-full max-w-4xl max-h-[80vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div className="flex items-center gap-3">
            <BarChart3 className="w-5 h-5 text-muted-foreground" />
            <div>
              <h2 className="text-lg font-semibold">{t('chart.suggestionsTitle')}</h2>
              <p className="text-sm text-muted-foreground">
                {loading ? (
                  <span className="flex items-center gap-2">
                    <Search className="w-3 h-3 animate-spin" />
                    {isAnalyzingSelection
                      ? t('chart.analyzingSelection')
                      : t('chart.analyzingNote')}{' '}
                    ({wordCount} {t('chart.words')})...
                  </span>
                ) : response?.hasData ? (
                  `${t('chart.found')} ${response?.detectedData || ''}`
                ) : (
                  t('chart.noDataDetected')
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-muted rounded-lg transition-colors"
            aria-label={t('common.close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-center">
                <Search className="w-12 h-12 mx-auto mb-4 text-muted-foreground animate-pulse" />
                <p className="text-muted-foreground">{t('chart.analyzing')}</p>
              </div>
            </div>
          ) : !response ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-center max-w-md">
                <Sparkles className="w-12 h-12 mx-auto mb-4 text-ai" />
                <h3 className="text-lg font-semibold mb-2">{t('chart.noDataDetected')}</h3>
                <p className="text-muted-foreground mb-4">{t('chart.aiAnalyzeHint')}</p>
                <button
                  type="button"
                  onClick={handleAnalyzeWithAi}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-ai text-ai-foreground rounded-lg hover:opacity-90 transition-opacity"
                >
                  <Sparkles className="w-4 h-4" />
                  {t('chart.analyzeWithAi')}
                </button>
              </div>
            </div>
          ) : response?.error ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-center max-w-md">
                <AlertCircle className="w-12 h-12 mx-auto mb-4 text-destructive" />
                <h3 className="text-lg font-semibold mb-2">{t('common.error')}</h3>
                <p className="text-sm text-muted-foreground mb-2">{response.error}</p>
                <details className="text-left text-xs text-muted-foreground mt-4">
                  <summary className="cursor-pointer hover:text-foreground">
                    {t('chart.debugInfo')}
                  </summary>
                  <pre className="mt-2 bg-muted p-2 rounded overflow-auto max-h-32">
                    analyzedText: {response.analyzedText}
                    {'\n'}detectedData: {response.detectedData}
                  </pre>
                </details>
              </div>
            </div>
          ) : !response?.hasData ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-center max-w-md">
                <AlertCircle className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-lg font-semibold mb-2">{t('chart.noDataDetected')}</h3>
                <p className="text-muted-foreground mb-4">{t('chart.noDataHint')}</p>
                <ul className="text-sm text-muted-foreground text-left inline-block">
                  <li>{t('chart.dataHint1')}</li>
                  <li>{t('chart.dataHint2')}</li>
                  <li>{t('chart.dataHint3')}</li>
                  <li>{t('chart.dataHint4')}</li>
                </ul>
                <div className="mt-4 pt-4 border-t border-border/50">
                  <details className="text-left">
                    <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                      {t('chart.debugShowAnalyzed')}
                    </summary>
                    <pre className="mt-2 text-xs bg-muted p-2 rounded overflow-auto max-h-32">
                      {textToAnalyze.substring(0, 500)}
                      {textToAnalyze.length > 500 && '...'}
                    </pre>
                  </details>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{t('chart.selectToInsert')}</p>

              {/* Chart suggestions grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {response.suggestions.map((suggestion, index) => {
                  const isSelected = selectedIndex === index
                  return (
                    <button
                      key={index}
                      onClick={() => handleSelectChart(suggestion)}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={cn(
                        'text-left p-4 rounded-xl border-2 transition-all hover:shadow-md',
                        isSelected
                          ? CHART_TYPE_COLORS[suggestion.type]?.replace('/10', '/20') ||
                              'border-primary bg-primary/5'
                          : 'border-border hover:border-primary/30',
                      )}
                    >
                      {/* Mini thumbnail */}
                      <div className="aspect-video bg-card rounded-lg mb-3 overflow-hidden flex items-center justify-center p-2">
                        <div className="w-full scale-75 origin-center">
                          <NoteChart
                            type={suggestion.type}
                            title={suggestion.title}
                            data={suggestion.data}
                            height={100}
                            showLegend={false}
                          />
                        </div>
                      </div>

                      {/* Chart type badge */}
                      <div className="mb-2">
                        <span
                          className={cn(
                            'text-xs font-medium px-2 py-1 rounded-full border',
                            CHART_TYPE_COLORS[suggestion.type] || CHART_TYPE_COLORS.bar,
                          )}
                        >
                          {suggestion.type}
                        </span>
                      </div>

                      {/* Title */}
                      <h3 className="font-semibold text-sm mb-1">{suggestion.title}</h3>

                      {/* Description */}
                      <p className="text-xs text-muted-foreground mb-2">{suggestion.description}</p>

                      {/* Rationale */}
                      {suggestion.rationale && (
                        <p className="text-xs text-muted-foreground/70 italic">
                          "{suggestion.rationale}"
                        </p>
                      )}

                      {/* Data preview */}
                      <div className="mt-2 pt-2 border-t border-border/50">
                        <p className="text-xs text-muted-foreground">
                          {suggestion.data.length} {t('chart.dataPoints')}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </div>

              {/* Keyboard hint */}
              <div className="flex items-center justify-center gap-4 pt-4 text-xs text-muted-foreground">
                <span>{t('chart.navigateHint')}</span>
                <span>{t('chart.selectHint')}</span>
                <span>{t('chart.escCancel')}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
