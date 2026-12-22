'use client'

import { signOut } from 'next-auth/react'

/** Ends the Memento session server-side (JWT revoked) and redirects to login. */
export async function performSignOut(callbackUrl = '/login') {
  await signOut({ redirectTo: callbackUrl })
}
