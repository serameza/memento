'use client'

import { useEffect } from 'react'

/** Unregisters old service workers. */
export function SwCleanup() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    void navigator.serviceWorker.getRegistrations().then((rs) => {
      rs.forEach((r) => {
        void r.unregister()
      })
    })
  }, [])
  return null
}
