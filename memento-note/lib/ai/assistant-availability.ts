/**
 * Whether the global AI assistant (components/ai-chat.tsx) is mounted, so other
 * surfaces (⌘K palette, sidebar, Today) only offer to open it when it can actually open.
 * The assistant toggles on the 'toggle-ai-chat' window event, opens on 'open-ai-chat'
 * (optionally with a question pre-filled — never sent without the user's click),
 * and on ⌘J / Ctrl J.
 */
let mountedCount = 0

export const OPEN_ASSISTANT_EVENT = 'open-ai-chat'
export type OpenAssistantDetail = { prompt?: string }

export function markAssistantMounted(): () => void {
  mountedCount += 1
  return () => {
    mountedCount = Math.max(0, mountedCount - 1)
  }
}

export function isAssistantAvailable(): boolean {
  return mountedCount > 0
}

export function openAssistant(prompt?: string): void {
  window.dispatchEvent(
    new CustomEvent<OpenAssistantDetail>(OPEN_ASSISTANT_EVENT, { detail: { prompt } }),
  )
}
