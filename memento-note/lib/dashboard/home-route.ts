/** True when /home shows the Second Brain dashboard (not list, editor, or filters). */
export function isDashboardHomeRoute(
  pathname: string,
  searchParams: Pick<URLSearchParams, 'get'>,
): boolean {
  if (pathname !== '/home') return false
  return (
    searchParams.get('forceList') !== '1' &&
    !searchParams.get('notebook') &&
    !searchParams.get('search') &&
    !searchParams.get('labels') &&
    !searchParams.get('shared') &&
    !searchParams.get('reminders') &&
    !searchParams.get('color') &&
    !searchParams.get('openNote')
  )
}
