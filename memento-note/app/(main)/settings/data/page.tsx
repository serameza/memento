'use client'

import { useState } from 'react'
import {
  Download,
  Upload,
  Trash2,
  Loader2,
  Sparkles,
  Database,
  ShieldAlert,
  FolderArchive,
} from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/lib/i18n'
import { usePlural } from '@/lib/i18n/use-plural'
import { useSession } from 'next-auth/react'
import { DeleteAccountDialog } from '@/components/legal/delete-account-dialog'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { SettingsGroup, SettingsRow } from '@/components/settings/settings-rows'
import { SettingsHelpBox } from '@/components/settings/settings-help-box'

export default function DataSettingsPage() {
  const { t } = useLanguage()
  const tp = usePlural()
  const router = useRouter()
  const { data: session } = useSession()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [isImportingExternal, setIsImportingExternal] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isReindexing, setIsReindexing] = useState(false)
  const [isCleaningUp, setIsCleaningUp] = useState(false)
  const [isZipExporting, setIsZipExporting] = useState(false)

  const handleZipExport = async () => {
    setIsZipExporting(true)
    try {
      const response = await fetch('/api/user/export')
      if (!response.ok) {
        let message = t('dataManagement.zipExport.failed')
        try {
          const body = (await response.json()) as { error?: string }
          if (body.error) message = body.error
        } catch {
          /* non-JSON error body */
        }
        toast.error(message)
        return
      }
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `memento-workspace-export-${new Date().toISOString().split('T')[0]}.zip`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(url)
      toast.success(t('dataManagement.zipExport.success'))
    } catch {
      toast.error(t('dataManagement.zipExport.failed'))
    } finally {
      setIsZipExporting(false)
    }
  }

  const handleExport = async () => {
    setIsExporting(true)
    try {
      const response = await fetch('/api/notes/export')
      if (response.ok) {
        const blob = await response.blob()
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `memento-export-${new Date().toISOString().split('T')[0]}.json`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        window.URL.revokeObjectURL(url)
        toast.success(t('dataManagement.export.success'))
      } else {
        throw new Error()
      }
    } catch {
      toast.error(t('dataManagement.export.failed'))
    } finally {
      setIsExporting(false)
    }
  }

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setIsImporting(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const response = await fetch('/api/notes/import', { method: 'POST', body: formData })
      if (response.ok) {
        const result = await response.json()
        toast.success(t('dataManagement.import.success', { count: result.notes ?? 0 }))
        router.refresh()
      } else {
        const error = await response.json()
        throw new Error(error.error || 'Import failed')
      }
    } catch (err: any) {
      toast.error(err.message || t('dataManagement.import.failed'))
    } finally {
      setIsImporting(false)
      event.target.value = ''
    }
  }

  const handleImportExternal = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    if (files.length === 0) return
    setIsImportingExternal(true)
    try {
      const formData = new FormData()
      for (const file of files) formData.append('files', file)
      const response = await fetch('/api/notes/import/external', { method: 'POST', body: formData })
      const result = await response.json()
      if (!response.ok && result.errorKey) {
        toast.error(result.error)
        return
      }
      if (!response.ok) throw new Error(result.error)
      toast.success(t('dataManagement.importExternal.success', { count: result.created }))
      if (result.skippedFiles?.length) {
        toast.message(tp('dataManagement.importExternal.skipped', result.skippedFiles.length))
      }
      router.refresh()
    } catch {
      toast.error(t('dataManagement.importExternal.failed'))
    } finally {
      setIsImportingExternal(false)
      event.target.value = ''
    }
  }

  const handleReindex = async () => {
    setIsReindexing(true)
    try {
      const response = await fetch('/api/notes/reindex', { method: 'POST' })
      if (response.ok) {
        const result = await response.json()
        toast.success(t('dataManagement.indexing.success', { count: result.count }))
      } else {
        throw new Error()
      }
    } catch {
      toast.error(t('dataManagement.indexing.failed'))
    } finally {
      setIsReindexing(false)
    }
  }

  const handleCleanup = async () => {
    setIsCleaningUp(true)
    try {
      const response = await fetch('/api/notes/cleanup', { method: 'POST' })
      if (response.ok) {
        const result = await response.json()
        toast.success(t('dataManagement.cleanup.success', { count: result.deletedLabels }))
      } else {
        throw new Error()
      }
    } catch {
      toast.error(t('dataManagement.cleanup.failed'))
    } finally {
      setIsCleaningUp(false)
    }
  }

  const handleDeleteAll = async () => {
    if (!confirm(t('dataManagement.delete.confirm'))) return
    setIsDeleting(true)
    try {
      const response = await fetch('/api/notes/delete-all', { method: 'POST' })
      if (response.ok) {
        toast.success(t('dataManagement.delete.success'))
        router.refresh()
      } else {
        throw new Error()
      }
    } catch {
      toast.error(t('dataManagement.delete.failed'))
    } finally {
      setIsDeleting(false)
    }
  }

  const cards = {
    zipExport: {
      icon: FolderArchive,
      title: t('dataManagement.zipExport.title'),
      description: t('dataManagement.zipExport.description'),
      loading: isZipExporting,
      loadingText: t('dataManagement.zipExporting'),
      buttonText: t('dataManagement.zipExport.button'),
      onAction: handleZipExport,
    },
    importExternal: {
      icon: Upload,
      title: t('dataManagement.importExternal.title'),
      description: t('dataManagement.importExternal.description'),
      loading: isImportingExternal,
      loadingText: t('dataManagement.importExternal.loading'),
      buttonText: t('dataManagement.importExternal.button'),
      onAction: () => document.getElementById('import-external-files')?.click(),
      fileInput: {
        id: 'import-external-files',
        accept: '.enex,.zip,.md,.markdown,.txt',
        multiple: true,
        onChange: handleImportExternal,
      },
    },
    jsonExport: {
      icon: Download,
      title: t('dataManagement.export.title'),
      description: t('dataManagement.export.description'),
      loading: isExporting,
      loadingText: t('dataManagement.exporting'),
      buttonText: t('dataManagement.export.button'),
      onAction: handleExport,
    },
    jsonImport: {
      icon: Upload,
      title: t('dataManagement.import.title'),
      description: t('dataManagement.import.description'),
      loading: isImporting,
      loadingText: t('dataManagement.importing'),
      buttonText: t('dataManagement.import.button'),
      onAction: () => document.getElementById('import-file')?.click(),
      fileInput: { id: 'import-file', accept: '.json', multiple: false, onChange: handleImport },
    },
    reindex: {
      icon: Sparkles,
      title: t('dataManagement.indexing.title'),
      description: t('dataManagement.indexing.description'),
      loading: isReindexing,
      loadingText: t('dataManagement.exporting'),
      buttonText: t('dataManagement.indexing.button'),
      onAction: handleReindex,
    },
    cleanup: {
      icon: Database,
      title: t('dataManagement.cleanup.title'),
      description: t('dataManagement.cleanup.description'),
      loading: isCleaningUp,
      loadingText: t('dataManagement.exporting'),
      buttonText: t('dataManagement.cleanup.button'),
      onAction: handleCleanup,
    },
  }

  type DataCard = (typeof cards)[keyof typeof cards]

  const renderRow = (card: DataCard) => (
    <SettingsRow
      key={card.title}
      label={card.title}
      description={card.description}
      stack
      control={
        <>
          {'fileInput' in card && (
            <input
              type="file"
              accept={card.fileInput.accept}
              multiple={card.fileInput.multiple}
              onChange={card.fileInput.onChange}
              disabled={card.loading}
              className="hidden"
              id={card.fileInput.id}
            />
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full px-3"
            onClick={card.onAction}
            disabled={card.loading}
          >
            {card.loading ? (
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
            ) : (
              <card.icon className="size-3.5" />
            )}
            {card.loading ? card.loadingText : card.buttonText}
          </Button>
        </>
      }
    />
  )

  return (
    <div className="space-y-12">
      <SettingsGroup
        title={t('appViews.settings.exportGroup')}
        description={t('appViews.settings.data.exportDesc')}
      >
        {renderRow(cards.zipExport)}
      </SettingsGroup>

      <SettingsGroup
        title={t('appViews.settings.importGroup')}
        description={t('appViews.settings.data.importDesc')}
      >
        {renderRow(cards.importExternal)}
      </SettingsGroup>

      <SettingsGroup
        title={t('appViews.settings.technicalBackupGroup')}
        description={t('appViews.settings.data.technicalBackupDesc')}
      >
        {renderRow(cards.jsonExport)}
        {renderRow(cards.jsonImport)}
      </SettingsGroup>

      <SettingsGroup
        title={t('appViews.settings.maintenanceGroup')}
        description={t('dataManagement.toolsDescription')}
      >
        {renderRow(cards.reindex)}
        {renderRow(cards.cleanup)}
      </SettingsGroup>

      <SettingsGroup
        tone="danger"
        title={t('dataManagement.dangerZone')}
        description={t('appViews.settings.data.dangerDesc')}
      >
        <SettingsRow
          label={t('dataManagement.delete.title')}
          description={t('dataManagement.delete.description')}
          stack
          control={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDeleteAll}
              disabled={isDeleting}
              className="rounded-full border-destructive/30 px-3 text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              {isDeleting ? (
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              {isDeleting ? t('dataManagement.deleting') : t('dataManagement.delete.button')}
            </Button>
          }
        />
        <SettingsRow
          label={t('account.deleteAccount.sectionTitle')}
          description={t('account.deleteAccount.sectionDescription')}
          stack
          control={
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="rounded-full px-3"
              onClick={() => setDeleteOpen(true)}
            >
              <ShieldAlert className="size-3.5" />
              {t('account.deleteAccount.buttonLabel')}
            </Button>
          }
        />
      </SettingsGroup>

      <SettingsHelpBox
        title={t('appViews.settings.dataHelp.title')}
        steps={[
          { text: t('appViews.settings.dataHelp.step1') },
          { text: t('appViews.settings.dataHelp.step2') },
          { text: t('appViews.settings.dataHelp.step3') },
          { text: t('appViews.settings.dataHelp.step4') },
          { text: t('appViews.settings.dataHelp.step5') },
        ]}
      />

      {session?.user?.email && (
        <DeleteAccountDialog
          userEmail={session.user.email}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
        />
      )}
    </div>
  )
}
