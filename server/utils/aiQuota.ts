/**
 * Spend guards for user-facing AI calls (Anthropic):
 *
 * - A per-user daily quota, counted in the append-only `ai_requests` table by
 *   fn_claim_ai_request (count + insert under a per-user lock, so parallel
 *   requests cannot all slip past one count). The claim happens BEFORE the
 *   model call; cached answers and the no-key fallback never claim.
 * - In-flight dedupe: identical concurrent requests (same cache key) share one
 *   promise, so a double tap or many viewers on a cold cache cost one call.
 *   The map is per server instance.
 *
 * Also set a monthly spend cap on the Anthropic key itself (release checklist).
 */
export type AiRequestKind = 'recap'

/** Keep in sync with runtimeConfig.aiDailyQuota in nuxt.config.ts. */
export const DEFAULT_AI_DAILY_QUOTA = 20

export class AiQuotaExceededError extends Error {
    constructor(readonly kind: AiRequestKind, readonly limit: number) {
        super(`AI quota exceeded (${kind}, ${limit} per day)`)
        this.name = 'AiQuotaExceededError'
    }
}

/** Reads the quota from runtime config (NUXT_AI_DAILY_QUOTA); invalid values fall back to the default. */
export function parseAiDailyQuota(value: unknown): number {
    const parsed = typeof value === 'number' ? value : Number(String(value ?? '').trim() || Number.NaN)
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : DEFAULT_AI_DAILY_QUOTA
}

/** The minimal part of the Supabase client the claim needs (easy to fake in tests). */
export interface QuotaRpcClient {
    rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown, error: { message: string } | null }>
}

/**
 * Records one AI request for the user, or throws AiQuotaExceededError when the
 * last 24 hours already hold `limit` of this kind. A database error throws too:
 * without a working counter the call is not made (fail closed).
 */
export async function claimAiRequest(db: QuotaRpcClient, userId: string, kind: AiRequestKind, limit: number): Promise<void> {
    if (limit <= 0) throw new AiQuotaExceededError(kind, limit)
    const { data, error } = await db.rpc('fn_claim_ai_request', { p_user_id: userId, p_kind: kind, p_limit: limit })
    if (error) throw new Error(`fn_claim_ai_request failed: ${error.message}`)
    if (data !== true) throw new AiQuotaExceededError(kind, limit)
}

/**
 * Runs `task` once per key while it is in flight; concurrent callers with the
 * same key get the same promise. When the shared task failed only because the
 * caller that started it was over ITS quota, a joiner runs the task itself
 * (with its own claim) instead of inheriting someone else's 429.
 */
export async function dedupeInflight<T>(inflight: Map<string, Promise<T>>, key: string, task: () => Promise<T>): Promise<T> {
    const existing = inflight.get(key)
    if (existing) {
        try {
            return await existing
        }
        catch (error) {
            if (!(error instanceof AiQuotaExceededError)) throw error
            if (inflight.get(key) === existing) inflight.delete(key)
            return dedupeInflight(inflight, key, task)
        }
    }
    const promise = task()
    inflight.set(key, promise)
    const clear = () => {
        if (inflight.get(key) === promise) inflight.delete(key)
    }
    promise.then(clear, clear)
    return promise
}
