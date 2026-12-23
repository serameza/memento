/**
 * Public demo (`DEMO_MODE=true`): visitors try Memento without signing up, each in a temporary account
 * of their own. Meant for a server that holds nothing else, see docs/DEMO.md.
 */

/** Life of a demo account. */
export const DEMO_ACCOUNT_HOURS = 24
/** Largest file accepted in the demo. */
export const DEMO_MAX_FILE_MB = 2
/** Files that one demo account can send. */
export const DEMO_MAX_FILES = 10
/** Demo accounts that one address can start in an hour. */
export const DEMO_STARTS_PER_HOUR = 10
/** Demo accounts alive at the same time, whatever their addresses. */
export const DEMO_MAX_ACCOUNTS = 5000

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === 'true'
}

/** Where a visitor can open a lasting account; without it, the demo only says how to install Memento. */
export function demoSignUpUrl(): string | undefined {
  return process.env.DEMO_SIGNUP_URL || undefined
}

/** A session outlives its cookie: the one of a demo account ends with the account. */
export function isDemoOver(expiresAt: unknown, now = Date.now()): boolean {
  return typeof expiresAt === 'number' && expiresAt <= now
}
