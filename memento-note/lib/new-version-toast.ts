import { toast } from 'sonner'
import { unstable_isUnrecognizedActionError } from 'next/navigation'

/**
 * After a deployment, a tab that stayed open calls server actions that no longer exist: they all
 * fail until the page is reloaded. Says so, and returns true, when that is the cause of `error`.
 */
export function notifyNewVersion(
  error: unknown,
  t: (key: string) => string,
  description = t('toast.newVersionDescription'),
): boolean {
  if (!unstable_isUnrecognizedActionError(error)) return false
  toast.warning(t('toast.newVersionTitle'), {
    id: 'new-version',
    description,
    duration: Infinity,
    action: { label: t('toast.reload'), onClick: () => window.location.reload() },
  })
  return true
}
