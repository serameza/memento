/** Where each AI provider keeps its key and address in the settings of the server. */

export type AIProvider =
  | 'ollama'
  | 'openai'
  | 'anthropic'
  | 'anthropic_custom'
  | 'custom'
  | 'deepseek'
  | 'openrouter'
  | 'mistral'
  | 'zai'
  | 'lmstudio'
  | 'google'
  | 'minimax'
  | 'glm'

// Config key names for each provider's API key (used to read/save from config)
export const API_KEY_CONFIG: Record<AIProvider, string> = {
  ollama: '',
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  anthropic_custom: 'ANTHROPIC_CUSTOM_API_KEY',
  deepseek: 'DEEPSEEK_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
  mistral: 'MISTRAL_API_KEY',
  zai: 'ZAI_API_KEY',
  lmstudio: 'LMSTUDIO_API_KEY',
  custom: 'CUSTOM_OPENAI_API_KEY',
  google: 'GOOGLE_GENERATIVE_AI_API_KEY',
  minimax: 'MINIMAX_API_KEY',
  glm: 'GLM_API_KEY',
}

export const BASE_URL_CONFIG: Record<AIProvider, string> = {
  ollama: 'OLLAMA_BASE_URL',
  openai: '',
  anthropic: '',
  anthropic_custom: 'ANTHROPIC_CUSTOM_BASE_URL',
  deepseek: '',
  openrouter: '',
  mistral: '',
  zai: '',
  lmstudio: 'LMSTUDIO_BASE_URL',
  custom: 'CUSTOM_OPENAI_BASE_URL',
  google: '',
  minimax: '',
  glm: '',
}

export const DEFAULT_BASE_URLS: Record<AIProvider, string> = {
  ollama: 'http://localhost:11434',
  openai: '',
  anthropic: '',
  anthropic_custom: '',
  deepseek: 'https://api.deepseek.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  mistral: 'https://api.mistral.ai/v1',
  zai: 'https://api.zukijourney.com/v1',
  lmstudio: 'http://localhost:1234/v1',
  custom: '',
  google: '',
  minimax: 'https://api.minimax.io/v1',
  glm: 'https://open.bigmodel.ai/api/paas/v4',
}
