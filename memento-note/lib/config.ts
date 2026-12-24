import { openSecret } from './crypto'
import prisma from './prisma'

// Environment variable fallbacks for system config keys
const ENV_FALLBACKS: Record<string, string> = {
  // AI providers
  AI_PROVIDER_TAGS: process.env.AI_PROVIDER_TAGS || '',
  AI_MODEL_TAGS: process.env.AI_MODEL_TAGS || '',
  AI_PROVIDER_EMBEDDING: process.env.AI_PROVIDER_EMBEDDING || '',
  AI_MODEL_EMBEDDING: process.env.AI_MODEL_EMBEDDING || '',
  AI_PROVIDER_CHAT: process.env.AI_PROVIDER_CHAT || '',
  AI_MODEL_CHAT: process.env.AI_MODEL_CHAT || '',
  AI_PROVIDER_CHAT_FALLBACK: process.env.AI_PROVIDER_CHAT_FALLBACK || '',
  AI_MODEL_CHAT_FALLBACK: process.env.AI_MODEL_CHAT_FALLBACK || '',
  // Slides generation — optional dedicated model (never auto-renamed)
  AI_PROVIDER_SLIDES: process.env.AI_PROVIDER_SLIDES || '',
  AI_MODEL_SLIDES: process.env.AI_MODEL_SLIDES || '',
  AI_PROVIDER_TAGS_FALLBACK: process.env.AI_PROVIDER_TAGS_FALLBACK || '',
  AI_MODEL_TAGS_FALLBACK: process.env.AI_MODEL_TAGS_FALLBACK || '',
  AI_PROVIDER_EMBEDDING_FALLBACK: process.env.AI_PROVIDER_EMBEDDING_FALLBACK || '',
  AI_MODEL_EMBEDDING_FALLBACK: process.env.AI_MODEL_EMBEDDING_FALLBACK || '',
  // Ollama
  OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL || '',
  // OpenAI
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
  // Anthropic (official Messages API)
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || '',
  // Anthropic via OpenAI-compatible proxy / gateway
  ANTHROPIC_CUSTOM_API_KEY: process.env.ANTHROPIC_CUSTOM_API_KEY || '',
  ANTHROPIC_CUSTOM_BASE_URL: process.env.ANTHROPIC_CUSTOM_BASE_URL || '',
  // Custom OpenAI
  CUSTOM_OPENAI_API_KEY: process.env.CUSTOM_OPENAI_API_KEY || '',
  CUSTOM_OPENAI_BASE_URL: process.env.CUSTOM_OPENAI_BASE_URL || '',
  // DeepSeek
  DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY || '',
  // OpenRouter
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || '',
  // Mistral
  MISTRAL_API_KEY: process.env.MISTRAL_API_KEY || '',
  // Z.AI
  ZAI_API_KEY: process.env.ZAI_API_KEY || '',
  // LM Studio
  LMSTUDIO_BASE_URL: process.env.LMSTUDIO_BASE_URL || '',
  LMSTUDIO_API_KEY: process.env.LMSTUDIO_API_KEY || '',
  // Email
  EMAIL_PROVIDER: process.env.EMAIL_PROVIDER || (process.env.RESEND_API_KEY ? 'resend' : 'smtp'),
  RESEND_API_KEY: process.env.RESEND_API_KEY || '',
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: process.env.SMTP_PORT || '587',
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  SMTP_FROM: process.env.SMTP_FROM || '',
  SMTP_SECURE: process.env.SMTP_SECURE || 'false',
  SMTP_IGNORE_CERT: process.env.SMTP_IGNORE_CERT || 'false',
  // Tools
  WEB_SEARCH_PROVIDER: process.env.WEB_SEARCH_PROVIDER || 'searxng',
  SEARXNG_URL: process.env.SEARXNG_URL || '',
  BRAVE_SEARCH_API_KEY: process.env.BRAVE_SEARCH_API_KEY || '',
  JINA_API_KEY: process.env.JINA_API_KEY || '',
  // Auth / misc
  NEXTAUTH_URL: process.env.NEXTAUTH_URL || '',
}

/** API keys and passwords: encrypted in the database, and never sent to the browser. */
export function isSecretConfigKey(key: string): boolean {
  return /_(API_KEY|PASS|PASSWORD|SECRET|TOKEN)$/.test(key)
}

/** Binds an encrypted setting to its name, see `sealSecret`. */
export const configSecretContext = (key: string) => `SystemConfig:${key}`

/** Settings of the server with their secrets, for server code only. */
export async function getSystemConfig() {
  const dbConfig: Record<string, string> = {}
  try {
    for (const { key, value } of await prisma.systemConfig.findMany()) {
      try {
        dbConfig[key] = isSecretConfigKey(key)
          ? await openSecret(value, configSecretContext(key))
          : value
      } catch {
        console.error(`[config] ${key} cannot be decrypted. Did MASTER_ENCRYPTION_KEY change?`)
      }
    }
  } catch (e) {
    console.error('Failed to load system config from DB:', e)
  }

  // Merge: DB values take precedence, env vars as fallback
  const merged = { ...ENV_FALLBACKS, ...dbConfig }
  return merged
}

/**
 * Get a config value with a default fallback
 */
async function getConfigValue(key: string, defaultValue: string = ''): Promise<string> {
  const config = await getSystemConfig()
  return config[key] || defaultValue
}

/**
 * Get a numeric config value with a default fallback
 */
export async function getConfigNumber(key: string, defaultValue: number): Promise<number> {
  const value = await getConfigValue(key, String(defaultValue))
  const num = parseFloat(value)
  return isNaN(num) ? defaultValue : num
}
