/**
 * Vitest setup file
 * This file is loaded before all tests
 */

import { config } from 'dotenv'

// Safety net: tests must never touch a real database.
// Prisma reads `.env` on its own, so load it here and redirect any database
// whose name does not end with `_test` to `<name>_test` before a client exists.
config()
const databaseUrl = process.env.DATABASE_URL
if (databaseUrl) {
  const url = new URL(databaseUrl)
  const dbName = url.pathname.replace(/^\//, '')
  if (!dbName.endsWith('_test')) {
    url.pathname = `/${dbName}_test`
    process.env.DATABASE_URL = url.toString()
  }
}
