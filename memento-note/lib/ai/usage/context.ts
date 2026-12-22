/**
 * Who an AI call is made for, and for which feature. The call itself happens deep inside a
 * provider, far from the route that knows the user, so the pair travels with the async context.
 *
 * `markAiUsage` must run synchronously at the start of the function that starts the AI work
 * (before its first `await`): the context then holds for the rest of the caller's request. Set
 * later, after an `await`, it would stay inside that function and the caller would not see it.
 * An AI call made outside any context is still recorded, without a user or a feature.
 */
import { AsyncLocalStorage } from 'node:async_hooks'

export type AiUsageContext = { userId?: string | null; feature?: string | null }

const storage = new AsyncLocalStorage<AiUsageContext>()

export function getAiUsageContext(): AiUsageContext {
  return storage.getStore() ?? {}
}

/** Mark the rest of the current request as working for this user and feature. */
export function markAiUsage(context: AiUsageContext): void {
  storage.enterWith({ ...getAiUsageContext(), ...context })
}

/** Run `fn` for this user and feature; the previous context is restored afterwards. */
export function runWithAiUsage<T>(context: AiUsageContext, fn: () => T): T {
  return storage.run({ ...getAiUsageContext(), ...context }, fn)
}
