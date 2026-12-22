/**
 * Tool Registry
 * Central registry for all agent tools.
 * Tools self-register on import via side-effect in index.ts.
 */

export interface ToolContext {
  userId: string
  agentId?: string
  actionId?: string
  conversationId?: string
  notebookId?: string
  noteId?: string
  webSearch?: boolean
  config: Record<string, string>
}

interface RegisteredTool {
  name: string
  description: string
  buildTool: (ctx: ToolContext) => any // Returns an AI SDK tool() synchronously
  isInternal: boolean // true = no API key needed
}

/**
 * Tools agents may no longer use: whole-note overwrite and arbitrary URL fetch can be driven by
 * injected web content. Existing agents keep their saved tool lists; these are just skipped.
 */
const AGENT_BLOCKED_TOOLS = new Set(['note_update', 'url_fetch'])
/** Tool names saved by older agent suggestions that never existed. */
const AGENT_TOOL_ALIASES: Record<string, string> = { read_url: 'web_scrape' }

class ToolRegistry {
  private tools: Map<string, RegisteredTool> = new Map()

  register(tool: RegisteredTool): void {
    this.tools.set(tool.name, tool)
  }

  get(name: string): RegisteredTool | undefined {
    return this.tools.get(name)
  }

  buildToolsForAgent(toolNames: string[], ctx: ToolContext): Record<string, any> {
    const built: Record<string, any> = {}
    for (const requested of toolNames) {
      const name = AGENT_TOOL_ALIASES[requested] ?? requested
      if (AGENT_BLOCKED_TOOLS.has(name)) continue
      const registered = this.tools.get(name)
      if (registered) {
        built[name] = registered.buildTool(ctx)
      }
    }
    return built
  }

  /**
   * Build tools for the chat endpoint.
   * Includes internal tools (note_search, note_read) and web tools when configured.
   * When webOnly is true, only web tools are included (no note access).
   */
  buildToolsForChat(ctx: ToolContext & { webOnly?: boolean }): Record<string, any> {
    const toolNames: string[] = ctx.webOnly
      ? []
      : [
          'note_search',
          'note_read',
          'note_find_and_update',
          'document_search',
          'task_extract',
          'insert_chart',
        ]

    // Add web tools only when user toggled web search AND config is present
    if (ctx.webSearch) {
      const hasWebSearch =
        ctx.config.WEB_SEARCH_PROVIDER || ctx.config.BRAVE_SEARCH_API_KEY || ctx.config.SEARXNG_URL
      if (hasWebSearch) {
        toolNames.push('web_search')
      }

      const hasWebScrape = ctx.config.JINA_API_KEY
      if (hasWebScrape) {
        toolNames.push('web_scrape')
      }
    }

    return this.buildToolsForAgent(toolNames, ctx)
  }

  getAvailableTools(): Array<{ name: string; description: string; isInternal: boolean }> {
    return Array.from(this.tools.values()).map((t) => ({
      name: t.name,
      description: t.description,
      isInternal: t.isInternal,
    }))
  }
}

// Singleton
export const toolRegistry = new ToolRegistry()
