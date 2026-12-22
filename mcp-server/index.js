#!/usr/bin/env node
/**
 * Memento MCP Server - Stdio Transport
 *
 * Features:
 * - Structured error handling
 * - Configuration validation
 * - Observability metrics
 * - Input validation
 * - Better logging
 *
 * Environment:
 *   DATABASE_URL   Prisma database URL
 *   USER_ID        Optional user ID filter
 *   APP_BASE_URL   Next.js app URL (default: http://localhost:3000)
 *   MCP_LOG_LEVEL  debug, info, warn, error (default: info)
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { PrismaClient } from '@prisma/client'
import { registerTools } from './tools.js'
import { requestContext } from './request-context.js'
import { validateApiKey } from './auth.js'
import config, { validateConfig, printConfig } from './config.js'
import {
  mcpError,
  mcpErrorContent,
  McpErrors,
  getErrorCategory,
  withErrorHandling,
  logError,
} from './errors.js'
import { recordError, recordDbQuery, getMetricsSummary } from './metrics.js'

// ═══════════════════════════════════════════════════════════════
// Configuration Validation
// ═══════════════════════════════════════════════════════════════

const configErrors = validateConfig()
if (configErrors.some((e) => e.critical)) {
  console.error('❌ CRITICAL CONFIGURATION ERRORS:')
  configErrors.forEach((e) => console.error(`   ${e.key}: ${e.message}`))
  process.exit(1)
}

if (configErrors.length > 0) {
  console.warn('⚠️  Configuration warnings:')
  configErrors.forEach((e) => console.warn(`   ${e.key}: ${e.message}`))
}

// ═══════════════════════════════════════════════════════════════
// Logging
// ═══════════════════════════════════════════════════════════════

const logLevels = { debug: 0, info: 1, warn: 2, error: 3, silent: 4 }
const currentLogLevel = logLevels[config.logLevel] ?? 1

function log(level, ...args) {
  if (logLevels[level] >= currentLogLevel) {
    const timestamp = new Date().toISOString()
    console.error(`[${timestamp}] [${level.toUpperCase()}]`, ...args)
  }
}

// ═══════════════════════════════════════════════════════════════
// Database Setup
// ═══════════════════════════════════════════════════════════════

const databaseUrl = config.databaseUrl
if (!databaseUrl) {
  console.error('ERROR: DATABASE_URL is required')
  process.exit(1)
}

const poolParams = `connection_limit=${config.connectionLimit}&pool_timeout=${config.poolTimeout}`

const prisma = new PrismaClient({
  datasources: {
    db: { url: `${databaseUrl}${databaseUrl.includes('?') ? '&' : '?'}${poolParams}` },
  },
  log: config.logLevel === 'debug' ? ['query', 'info', 'warn', 'error'] : ['warn', 'error'],
})

// Wrap Prisma for metrics
const originalQuery = prisma.$queryRaw.bind(prisma)
prisma.$queryRaw = async (...args) => {
  const start = Date.now()
  try {
    const result = await originalQuery(...args)
    recordDbQuery(true, Date.now() - start)
    return result
  } catch (error) {
    recordDbQuery(false, Date.now() - start)
    throw error
  }
}

// ═══════════════════════════════════════════════════════════════
// MCP Server Setup with Input Validation
// ═══════════════════════════════════════════════════════════════

const server = new Server(
  { name: 'memento-mcp-server', version: '3.2.0' },
  { capabilities: { tools: {} } },
)

registerTools(server, prisma)

// stdio has no request headers: the user comes from USER_ID, or from a personal key
// created in Settings > MCP (MEMENTO_API_KEY, or MCP_API_KEY when it is an mcp_sk_ key).
async function resolveStdioUserId() {
  if (config.userId) return config.userId
  const key = process.env.MEMENTO_API_KEY || config.staticApiKey
  if (key?.startsWith('mcp_sk_')) {
    const keyUser = await validateApiKey(prisma, key)
    if (keyUser) return keyUser.userId
    console.error('ERROR: the API key is invalid, inactive, or the account has no MCP access')
  }
  return null
}

// ═══════════════════════════════════════════════════════════════
// Main
// ═══════════════════════════════════════════════════════════════

async function main() {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (error) {
    console.error('FATAL: Database connection failed:', error.message)
    process.exit(1)
  }

  const userId = await resolveStdioUserId()
  if (!userId) {
    console.error('ERROR: set MEMENTO_API_KEY (a key from Settings > MCP) or USER_ID')
    process.exit(1)
  }

  const transport = new StdioServerTransport()
  await server.connect(transport)

  // Attach the user context before the SDK handles each message (arguments are validated inside
  // the tools/call handler, see tools.js).
  const handleMessage = transport.onmessage
  transport.onmessage = (message, extra) => {
    requestContext.run({ userId }, () => handleMessage(message, extra))
  }

  // Print configuration to stderr (won't interfere with stdio protocol)
  if (config.logLevel !== 'silent') {
    console.error(`
╔═══════════════════════════════════════════════════════╗
║  Memento MCP Server v3.2.0                             ║
║  Stdio Transport                                       ║
╚═══════════════════════════════════════════════════════╝

  Mode:      stdio
  User:      ${config.userId || 'all'}
  Log Level: ${config.logLevel}
`)
  }

  log('info', 'MCP Server ready')
}

main().catch((error) => {
  console.error('Server error:', error)
  process.exit(1)
})

// ═══════════════════════════════════════════════════════════════
// Shutdown Handler
// ═══════════════════════════════════════════════════════════════

async function shutdown() {
  log('info', 'Shutting down...')
  await prisma.$disconnect()
  process.exit(0)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
process.on('uncaughtException', (err) => {
  logError(log, err)
  process.exit(1)
})
process.on('unhandledRejection', (reason) => {
  log('error', 'Unhandled rejection:', reason)
  recordError(getErrorCategory(McpErrors.INTERNAL_ERROR.code), 'unhandled_rejection')
})
