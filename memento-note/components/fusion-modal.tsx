'use client'

import { useState, useEffect, useCallback } from 'react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { X, Link2, Sparkles, Edit, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Note } from '@/lib/types'
import { useLanguage } from '@/lib/i18n/LanguageProvider'
import { usePlural } from '@/lib/i18n/use-plural'
import { useAiConsent } from '@/components/legal/ai-consent-provider'

interface FusionModalProps {
  isOpen: boolean
  onClose: () => void
  notes: Array<Partial<Note>>
  onConfirmFusion: (
    mergedNote: { title: string; content: string },
    options: FusionOptions,
  ) => Promise<void>
}

interface FusionOptions {
  archiveOriginals: boolean
  keepAllTags: boolean
  useLatestTitle: boolean
  createBacklinks: boolean
}

export function FusionModal({ isOpen, onClose, notes, onConfirmFusion }: FusionModalProps) {
  const { t } = useLanguage()
  const tp = usePlural()
  const { requestAiConsent } = useAiConsent()
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>(
    notes.filter((n) => n.id).map((n) => n.id!),
  )
  const [customPrompt, setCustomPrompt] = useState('')
  const [fusionPreview, setFusionPreview] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [generationError, setGenerationError] = useState<string | null>(null)

  const [options, setOptions] = useState<FusionOptions>({
    archiveOriginals: true,
    keepAllTags: true,
    useLatestTitle: false,
    createBacklinks: false,
  })

  // AI generation is never automatic: it only runs on an explicit click of the "Generate" button.

  const handleGenerateFusion = useCallback(async () => {
    if (selectedNoteIds.length < 2) return

    const consented = await requestAiConsent()
    if (!consented) return

    setIsGenerating(true)
    setGenerationError(null)
    setFusionPreview('')
    setIsEditing(false)

    try {
      const res = await fetch('/api/ai/echo/fusion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          noteIds: selectedNoteIds,
          prompt: customPrompt,
        }),
      })

      const data = await res.json().catch(() => ({}))

      if (!res.ok) {
        throw new Error(data.errorKey ? t(data.errorKey) : t('memoryEcho.fusion.generateError'))
      }

      if (!data.fusedNote) {
        throw new Error(t('memoryEcho.fusion.noContentReturned'))
      }

      setFusionPreview(data.fusedNote)
    } catch (error) {
      console.error('[FusionModal] Failed to generate:', error)
      const errorMessage =
        error instanceof Error ? error.message : t('memoryEcho.fusion.generateError')
      setGenerationError(errorMessage)
    } finally {
      setIsGenerating(false)
    }
  }, [selectedNoteIds, customPrompt, requestAiConsent, t])

  // Reset the generated preview when the modal closes.
  useEffect(() => {
    if (isOpen) return
    setGenerationError(null)
    setFusionPreview('')
    setIsEditing(false)
  }, [isOpen])

  const handleConfirm = async () => {
    // Confirming never triggers a (paid) generation: a preview must exist first.
    if (isGenerating || !fusionPreview) return

    setIsGenerating(true)
    try {
      // Parse the preview into title and content
      const lines = fusionPreview.split('\n')
      let title = ''
      let content = fusionPreview.trim()

      const firstLine = lines[0].trim()
      if (firstLine.startsWith('#')) {
        title = firstLine.replace(/^#+\s*/, '').trim()
        content = lines.slice(1).join('\n').trim()
      } else {
        // No markdown heading — use first meaningful line as title
        title = firstLine.length > 100 ? firstLine.substring(0, 100) + '...' : firstLine
        content = lines.slice(1).join('\n').trim()
      }

      if (!title) {
        title = notes[0]?.title || t('memoryEcho.comparison.untitled')
      }

      await onConfirmFusion({ title, content }, options)

      onClose()
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        showCloseButton={false}
        className="max-w-3xl max-h-[90vh] overflow-hidden flex flex-col p-0"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-ai rounded-full">
              <Link2 className="h-5 w-5 text-ai" />
            </div>
            <div>
              <DialogTitle className="text-xl font-semibold">
                {t('memoryEcho.fusion.title')}
              </DialogTitle>
              <DialogDescription className="text-sm text-foreground">
                {tp('memoryEcho.fusion.mergeNotes', selectedNoteIds.length)}
              </DialogDescription>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Section 1: Note Selection */}
          <div className="p-6 border-b">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              {t('memoryEcho.fusion.notesToMerge')}
            </h3>
            <div className="space-y-2">
              {notes
                .filter((n) => n.id)
                .map((note) => (
                  <div
                    key={note.id}
                    className={cn(
                      'flex items-start gap-3 p-3 rounded-lg border transition-colors',
                      selectedNoteIds.includes(note.id!)
                        ? 'border-ai bg-ai'
                        : 'border-border opacity-50',
                    )}
                  >
                    <Checkbox
                      id={`note-${note.id}`}
                      checked={selectedNoteIds.includes(note.id!)}
                      onCheckedChange={(checked) => {
                        if (checked && note.id) {
                          setSelectedNoteIds([...selectedNoteIds, note.id])
                        } else if (note.id) {
                          setSelectedNoteIds(selectedNoteIds.filter((id) => id !== note.id))
                        }
                      }}
                    />
                    <label htmlFor={`note-${note.id}`} className="flex-1 cursor-pointer">
                      <div className="font-medium text-sm text-foreground">
                        {note.title || t('memoryEcho.comparison.untitled')}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {note.createdAt
                          ? new Date(note.createdAt).toLocaleDateString()
                          : t('memoryEcho.fusion.unknownDate')}
                      </div>
                    </label>
                  </div>
                ))}
            </div>
          </div>

          {/* Section 2: Custom Prompt (Optional) */}
          <div className="p-6 border-b">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              {t('memoryEcho.fusion.optionalPrompt')}
            </h3>
            <Textarea
              placeholder={t('memoryEcho.fusion.promptPlaceholder')}
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              rows={3}
              className="resize-none"
            />
            <Button
              size="sm"
              variant={fusionPreview ? 'outline' : 'default'}
              className="mt-2"
              onClick={handleGenerateFusion}
              disabled={isGenerating || selectedNoteIds.length < 2}
            >
              {isGenerating ? (
                <>
                  <Sparkles className="h-4 w-4 mr-2 animate-spin" />
                  {t('memoryEcho.fusion.generating')}
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 mr-2" />
                  {t('memoryEcho.fusion.generateFusion')}
                </>
              )}
            </Button>
          </div>

          {/* Error Message */}
          {generationError && (
            <div className="mx-6 mt-4 p-4 bg-destructive/10 border border-destructive/25 rounded-lg">
              <p className="text-sm text-destructive">
                {t('memoryEcho.fusion.error')}: {generationError}
              </p>
            </div>
          )}

          {/* Section 3: Preview */}
          {fusionPreview && (
            <div className="p-6 border-b">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  {t('memoryEcho.fusion.previewTitle')}
                </h3>
                {!isEditing && (
                  <Button size="sm" variant="ghost" onClick={() => setIsEditing(true)}>
                    <Edit className="h-4 w-4 mr-2" />
                    {t('memoryEcho.fusion.modify')}
                  </Button>
                )}
              </div>
              {isEditing ? (
                <Textarea
                  value={fusionPreview}
                  onChange={(e) => setFusionPreview(e.target.value)}
                  rows={10}
                  className="resize-none font-mono text-sm"
                />
              ) : (
                <div className="border rounded-lg p-4 bg-card">
                  <pre className="text-sm text-foreground whitespace-pre-wrap font-sans">
                    {fusionPreview}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* Section 4: Options */}
          <div className="p-6">
            <h3 className="text-sm font-semibold mb-3">{t('memoryEcho.fusion.optionsTitle')}</h3>
            <div className="space-y-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <Checkbox
                  checked={options.archiveOriginals}
                  onCheckedChange={(checked) =>
                    setOptions({ ...options, archiveOriginals: !!checked })
                  }
                />
                <span className="text-sm text-foreground">
                  {t('memoryEcho.fusion.archiveOriginals')}
                </span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <Checkbox
                  checked={options.keepAllTags}
                  onCheckedChange={(checked) => setOptions({ ...options, keepAllTags: !!checked })}
                />
                <span className="text-sm text-foreground">
                  {t('memoryEcho.fusion.keepAllTags')}
                </span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <Checkbox
                  checked={options.useLatestTitle}
                  onCheckedChange={(checked) =>
                    setOptions({ ...options, useLatestTitle: !!checked })
                  }
                />
                <span className="text-sm text-foreground">
                  {t('memoryEcho.fusion.useLatestTitle')}
                </span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <Checkbox
                  checked={options.createBacklinks}
                  onCheckedChange={(checked) =>
                    setOptions({ ...options, createBacklinks: !!checked })
                  }
                />
                <span className="text-sm text-foreground">
                  {t('memoryEcho.fusion.createBacklinks')}
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t bg-muted">
          <div className="flex items-center justify-between">
            <Button variant="ghost" onClick={onClose}>
              {t('memoryEcho.fusion.cancel')}
            </Button>

            <div className="flex items-center gap-2">
              {isEditing && (
                <Button variant="outline" onClick={() => setIsEditing(false)}>
                  {t('memoryEcho.fusion.finishEditing')}
                </Button>
              )}

              <Button
                onClick={handleConfirm}
                disabled={selectedNoteIds.length < 2 || isGenerating || !fusionPreview}
                className="bg-ai hover:bg-ai text-ai-foreground"
              >
                <Check className="h-4 w-4 mr-2" />
                {isGenerating ? (
                  <>
                    <Sparkles className="h-4 w-4 mr-2 animate-spin" />
                    {t('memoryEcho.fusion.generating')}
                  </>
                ) : (
                  t('memoryEcho.fusion.confirmFusion')
                )}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
