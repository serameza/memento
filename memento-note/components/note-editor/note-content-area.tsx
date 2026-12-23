'use client'

import { useNoteEditorContext } from './note-editor-context'
import { RichTextEditor } from '@/components/rich-text-editor'
import { MarkdownContent } from '@/components/markdown-content'
import { MarkdownSlashCommands } from '@/components/markdown-slash-commands'
import { GhostTags } from '@/components/ghost-tags'
import { Textarea } from '@/components/ui/textarea'
import { useLanguage } from '@/lib/i18n'
import { uploadImage } from '@/lib/client/upload-image'
import { freshNoteTitle } from '@/lib/navigation/fresh-notes'
import { cn } from '@/lib/utils'

export function NoteContentArea() {
  const { state, actions, readOnly, fullPage, textareaRef, note, richTextEditorRef } =
    useNoteEditorContext()
  const { t } = useLanguage()
  // A new journal entry already has its title, the date: straight to the text.
  const hasAutomaticTitle = freshNoteTitle(note.id) !== ''

  // Markdown preview mode
  if (state.isMarkdown && state.showMarkdownPreview) {
    return (
      <div
        className={cn(
          'min-h-[280px] cursor-text prose prose-lg dark:prose-invert max-w-none leading-relaxed',
          fullPage ? '' : 'p-3 rounded-md border border-border/40 bg-muted/20',
        )}
        onClick={() => !readOnly && actions.setShowMarkdownPreview(false)}
      >
        <MarkdownContent content={state.content} />
        {!readOnly && (
          <p className="text-xs text-foreground/30 mt-8 select-none not-prose italic">
            {t('editor.clickToEdit')}
          </p>
        )}
      </div>
    )
  }

  // Markdown edit mode — controlled textareas need the value updated on every keystroke
  if (state.isMarkdown) {
    if (fullPage) {
      return (
        <div className="relative">
          <textarea
            ref={textareaRef}
            dir="auto"
            placeholder={t('notes.takeNote')}
            value={state.content}
            onFocus={() => actions.setShowMarkdownPreview(false)}
            onChange={(e) => actions.setContentImmediate(e.target.value)}
            disabled={readOnly}
            className="w-full min-h-[280px] border-0 outline-none px-0 bg-transparent editor-body leading-relaxed resize-none overflow-hidden placeholder:text-foreground/30 text-foreground"
          />
          {!readOnly && (
            <MarkdownSlashCommands
              textareaRef={textareaRef as React.RefObject<HTMLTextAreaElement>}
              value={state.content}
              onChange={(v: string) => actions.setContentImmediate(v)}
            />
          )}
        </div>
      )
    }

    return (
      <div className="space-y-2">
        <Textarea
          dir="auto"
          placeholder={t('notes.takeNoteMarkdown')}
          value={state.content}
          onChange={(e) => actions.setContentImmediate(e.target.value)}
          disabled={readOnly}
          className={cn(
            'min-h-[200px] border-0 focus-visible:ring-0 px-0 bg-transparent resize-none text-sm leading-relaxed',
            readOnly && 'cursor-default',
          )}
        />
        <GhostTags
          suggestions={state.filteredSuggestions}
          addedTags={state.labels}
          isAnalyzing={state.isAnalyzingSuggestions}
          onSelectTag={actions.handleSelectGhostTag}
          onDismissTag={actions.handleDismissGhostTag}
        />
      </div>
    )
  }

  // Richtext mode (default)
  if (fullPage) {
    return (
      <div className="fullpage-editor">
        <RichTextEditor
          ref={richTextEditorRef}
          content={state.content}
          onChange={(v: string) => actions.setContentImmediate(v)}
          onChangeImmediate={(v: string) => actions.setContentImmediate(v)}
          readOnly={readOnly}
          className="min-h-[280px]"
          onImageUpload={uploadImage}
          noteId={note.id}
          notebookId={note.notebookId}
          noteTitle={state.title || note.title || undefined}
          sourceUrl={note.sourceUrl}
          autoFocus={hasAutomaticTitle}
        />
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <RichTextEditor
        ref={richTextEditorRef}
        content={state.content}
        onChange={actions.setContent}
        onChangeImmediate={actions.setContentImmediate}
        readOnly={readOnly}
        className="min-h-[200px]"
        onImageUpload={uploadImage}
        noteId={note.id}
        notebookId={note.notebookId}
        noteTitle={state.title || note.title || undefined}
        sourceUrl={note.sourceUrl}
        autoFocus={hasAutomaticTitle}
      />
      <GhostTags
        suggestions={state.filteredSuggestions}
        addedTags={state.labels}
        isAnalyzing={state.isAnalyzingSuggestions}
        onSelectTag={actions.handleSelectGhostTag}
        onDismissTag={actions.handleDismissGhostTag}
      />
    </div>
  )
}
