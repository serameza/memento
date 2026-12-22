'use client'

import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { AlertCircle, ArrowRight, Loader2, Sparkles, Upload } from 'lucide-react'
import { createNote } from '@/app/actions/notes'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n'
import { emitNoteChange } from '@/lib/note-change-sync'
import { addExampleNotes } from './add-example-notes'

interface Props {
  /** The first note exists: open it. */
  onNoteCreated: (noteId: string) => void
  /** Example or imported notes exist: show what the search does with them. */
  onNotesAdded: () => void
  onSkip: () => void
}

/** Same importer as Settings → Data (Evernote .enex, Notion .zip, Markdown), same texts. */
const IMPORT_ACCEPT = '.enex,.zip,.md,.markdown,.txt'

type Busy = 'write' | 'example' | 'import' | null

/**
 * The welcome screen, on its own: write a first note. Looking at an example and importing an
 * archive stay one click away, below.
 */
export function OnboardingStepStart({ onNoteCreated, onNotesAdded, onSkip }: Props) {
  const { language, t } = useLanguage()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  async function run(kind: Exclude<Busy, null>, failure: string, action: () => Promise<void>) {
    if (busy) return
    setBusy(kind)
    setError(null)
    try {
      await action()
    } catch (e) {
      console.error('[Onboarding]', kind, e)
      setError(failure)
    } finally {
      setBusy(null)
    }
  }

  const saveNote = () =>
    run('write', t('onboarding.first_note_error'), async () => {
      const value = text.trim()
      if (!value) return
      const words = value.split(/\s+/)
      const title = words.slice(0, 5).join(' ') + (words.length > 5 ? '…' : '')
      const content = value
        .split(/\n+/)
        .map((line) => `<p>${line.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`)
        .join('')
      const note = await createNote({ title, content })
      if (!note) throw new Error('No note returned')
      emitNoteChange({ type: 'created', note })
      onNoteCreated(note.id)
    })

  const showExample = () =>
    run('example', t('onboarding.demo_notes_failed'), async () => {
      await addExampleNotes(language)
      onNotesAdded()
    })

  const importFiles = (files: File[]) =>
    run('import', t('dataManagement.importExternal.failed'), async () => {
      const formData = new FormData()
      for (const file of files) formData.append('files', file)
      const res = await fetch('/api/notes/import/external', { method: 'POST', body: formData })
      const result = await res.json()
      if (!res.ok || !result.success || !result.created)
        throw new Error(result.error || `Import failed (${res.status})`)
      onNotesAdded()
    })

  const spinner = <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="flex flex-col"
    >
      <h2
        className="break-words pe-10 font-serif text-[44px] font-normal leading-[1.02] tracking-[-0.025em] text-foreground [overflow-wrap:anywhere] sm:text-[52px]"
        dir="auto"
      >
        {/* No "Hello {name}" here: the home page behind the dimmed overlay already greets the user. */}
        {t('appViews.onboarding.welcomeTitle')}
      </h2>
      <p className="mt-3 font-serif text-[20px] leading-[1.45] text-body-ink sm:text-[22px]">
        {t('onboarding.welcome_subtitle')}
      </p>

      <form
        className="mt-7 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void saveNote()
        }}
      >
        <label htmlFor="onboarding-first-note" className="text-sm font-medium text-foreground">
          {t('onboarding.first_note_label')}
        </label>
        <textarea
          id="onboarding-first-note"
          autoFocus
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void saveNote()
            }
          }}
          placeholder={t('onboarding.first_note_placeholder')}
          dir="auto"
          disabled={busy !== null}
          className="w-full resize-none rounded-2xl border border-border bg-background px-4 py-3 text-[16px] leading-[1.5] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        />
        <Button
          type="submit"
          variant="ink"
          className="h-11 w-full text-sm"
          disabled={busy !== null || !text.trim()}
        >
          {busy === 'write' ? spinner : null}
          {t('onboarding.first_note_cta')}
          {busy === 'write' ? null : <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />}
        </Button>
      </form>

      {error && (
        <p
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}

      <p className="mt-6 text-[13px] text-muted-foreground">{t('onboarding.start_otherwise')}</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full rounded-full bg-card text-sm"
          onClick={showExample}
          disabled={busy !== null}
          title={t('appViews.onboarding.notesHint')}
        >
          {busy === 'example' ? spinner : <Sparkles className="size-4" aria-hidden />}
          {busy === 'example'
            ? t('onboarding.creating_demo_notes')
            : t('onboarding.step_notes_demo')}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept={IMPORT_ACCEPT}
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            if (files.length) void importFiles(files)
          }}
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full rounded-full bg-card text-sm"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy !== null}
          title={t('dataManagement.importExternal.description')}
        >
          {busy === 'import' ? spinner : <Upload className="size-4" aria-hidden />}
          {busy === 'import'
            ? t('dataManagement.importExternal.loading')
            : t('onboarding.step_notes_import')}
        </Button>
      </div>
      <p className="mt-2 text-[13px] leading-[1.5] text-muted-foreground">
        {t('dataManagement.importExternal.description')}
      </p>

      <button
        type="button"
        onClick={onSkip}
        className="mt-3 self-center rounded-full px-4 py-2 text-[13px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t('onboarding.skip')}
      </button>
    </motion.div>
  )
}
