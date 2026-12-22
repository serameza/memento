'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Search, Sparkles, Link2, X, Folder } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import { Button } from '@/components/ui/button'

export interface BlockSuggestion {
  blockId: string
  noteId: string
  noteTitle: string
  notebookName: string
  content: string
  snippet: string
  score?: number
}

interface BlockPickerProps {
  isOpen: boolean
  onClose: () => void
  currentNoteId?: string
  onSelectBlock: (block: BlockSuggestion) => void
}

export function BlockPicker({ isOpen, onClose, currentNoteId, onSelectBlock }: BlockPickerProps) {
  const { t } = useLanguage()
  const [activeTab, setActiveTab] = useState<'suggestions' | 'search'>('suggestions')
  const [searchQuery, setSearchQuery] = useState('')
  const [suggestions, setSuggestions] = useState<BlockSuggestion[]>([])
  const [searchResults, setSearchResults] = useState<BlockSuggestion[]>([])
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [loadingSearch, setLoadingSearch] = useState(false)

  // Load AI suggestions when opening
  useEffect(() => {
    if (!isOpen || !currentNoteId) return
    setLoadingSuggestions(true)
    fetch(`/api/blocks/suggestions?noteId=${currentNoteId}`)
      .then((r) => r.json())
      .then((data: { blocks: BlockSuggestion[] }) => setSuggestions(data.blocks || []))
      .catch(() => setSuggestions([]))
      .finally(() => setLoadingSuggestions(false))
  }, [isOpen, currentNoteId])

  // Debounced search
  useEffect(() => {
    if (activeTab !== 'search') return
    if (!searchQuery.trim()) {
      setSearchResults([])
      return
    }
    const timer = setTimeout(() => {
      setLoadingSearch(true)
      const params = new URLSearchParams({ q: searchQuery })
      if (currentNoteId) params.set('excludeNoteId', currentNoteId)
      fetch(`/api/blocks/search?${params}`)
        .then((r) => r.json())
        .then((data: { blocks: BlockSuggestion[] }) => setSearchResults(data.blocks || []))
        .catch(() => setSearchResults([]))
        .finally(() => setLoadingSearch(false))
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQuery, activeTab, currentNoteId])

  if (!isOpen) return null

  const displayBlocks = activeTab === 'suggestions' ? suggestions : searchResults
  const isLoading = activeTab === 'suggestions' ? loadingSuggestions : loadingSearch

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/30 dark:bg-black/50 backdrop-blur-sm">
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 15 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 15 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="w-[480px] max-w-full bg-muted backdrop-blur-md rounded-2xl border border-border shadow-2xl flex flex-col max-h-[85vh] overflow-hidden"
          >
            {/* Header */}
            <div className="p-4 border-b border-border/60 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-brand-accent/10 flex items-center justify-center text-brand-accent">
                  <Link2 size={15} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground font-reading">
                    {t('blockPicker.title')}
                  </h3>
                  <p className="text-xs text-concrete font-medium">{t('blockPicker.subtitle')}</p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={onClose}
                aria-label={t('common.close')}
                className="rounded-full text-concrete"
              >
                <X size={16} className="size-4" />
              </Button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-border/40 px-3 bg-foreground/[0.01]">
              {(['suggestions', 'search'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 py-3 text-xs font-extrabold transition-all relative ${
                    activeTab === tab ? 'text-brand-accent ' : 'text-concrete hover:text-ink/70'
                  }`}
                >
                  <span className="flex items-center justify-center gap-1.5">
                    {tab === 'suggestions' ? <Sparkles size={11} /> : <Search size={11} />}
                    {tab === 'suggestions'
                      ? t('blockPicker.tabSuggestions')
                      : t('blockPicker.tabSearch')}
                  </span>
                  {activeTab === tab && (
                    <motion.div
                      layoutId="pickerTab"
                      className="absolute bottom-0 left-0 right-0 h-[2px] bg-brand-accent"
                    />
                  )}
                </button>
              ))}
            </div>

            {/* Search input */}
            {activeTab === 'search' && (
              <div className="p-3 border-b border-border/40 bg-card/40">
                <div className="relative flex items-center">
                  <Search
                    size={14}
                    className="absolute left-3.5 text-concrete pointer-events-none"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('blockPicker.searchPlaceholder')}
                    className="w-full bg-card border border-border rounded-xl pl-9 pr-4 py-2 text-xs outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent/20 transition-all font-sans"
                    autoFocus
                  />
                </div>
              </div>
            )}

            {/* Block list */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
              {isLoading ? (
                <div className="text-center py-12 text-concrete text-xs">
                  <div className="animate-spin w-4 h-4 border-2 border-brand-accent border-t-transparent rounded-full mx-auto mb-2" />
                  {t('blockPicker.loading')}
                </div>
              ) : displayBlocks.length > 0 ? (
                displayBlocks.map((block) => (
                  <button
                    key={`${block.noteId}-${block.blockId}`}
                    onClick={() => onSelectBlock(block)}
                    className="w-full text-left p-3 rounded-xl border border-transparent hover:border-border hover:bg-card/70 bg-card/30 transition-all group relative flex gap-3.5"
                  >
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="font-reading italic text-[13px] leading-relaxed text-foreground/90 group-hover:text-brand-accent transition-colors line-clamp-2">
                        « {block.snippet} »
                      </p>
                      <div className="flex items-center gap-2 text-xs text-concrete font-medium">
                        <span className="truncate max-w-[150px] font-semibold">
                          {block.noteTitle}
                        </span>
                        <span className="opacity-40">•</span>
                        <span className="flex items-center gap-1 text-xs bg-foreground/5 py-0.5 px-1.5 rounded">
                          <Folder size={10} className="opacity-60" />
                          {block.notebookName}
                        </span>
                      </div>
                    </div>
                    {block.score !== undefined && (
                      <div className="shrink-0 flex flex-col justify-center items-end">
                        <span className="text-xs font-mono bg-brand-accent/10 text-brand-accent font-bold px-2 py-0.5 rounded-full border border-brand-accent/10">
                          {t('blockPicker.affinity', { score: block.score })}
                        </span>
                      </div>
                    )}
                  </button>
                ))
              ) : (
                <div className="text-center py-12 text-concrete italic text-xs">
                  {activeTab === 'suggestions'
                    ? t('blockPicker.noSuggestions')
                    : searchQuery
                      ? t('blockPicker.noResults')
                      : t('blockPicker.typeToSearch')}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
