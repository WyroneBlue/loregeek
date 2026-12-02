import { createError, type H3Error } from 'h3'

/**
 * Error helpers for the public API routes. Raw database or upstream messages
 * stay in the server log; the client only gets a status, a generic message
 * and a stable `data.code` it can map to its own copy.
 *
 * Codes the client may see (besides validation's fieldErrors):
 *   server_error         500, anything unexpected (details in the log)
 *   ai_quota_exceeded    429, the daily AI quota is used up
 *   ai_unavailable       503, AI recaps are off (no key or switched off)
 *   ai_failed            502, the model call failed; try again later
 *   review_rate_limited  429, too many review submissions this hour
 *   report_limit_reached 429, too many review reports today
 *   review_not_reportable 404, the review does not exist or is not public
 *   tmdb_title_unknown   404, tmdbId is not in the bundled catalogue
 */
export type ApiErrorCode =
    | 'server_error'
    | 'ai_quota_exceeded'
    | 'ai_unavailable'
    | 'ai_failed'
    | 'review_rate_limited'
    | 'report_limit_reached'
    | 'review_not_reportable'
    | 'tmdb_title_unknown'

/** A 4xx (or 5xx) error with a stable code and a short English message. */
export function codedError(statusCode: number, code: ApiErrorCode, message: string): H3Error {
    return createError({ statusCode, statusMessage: message, message, data: { code } })
}

/** Logs the cause server-side and returns a generic 500 for the client. */
export function serverFailure(context: string, cause?: unknown): H3Error {
    const detail = cause && typeof cause === 'object' && 'message' in cause ? (cause as { message: unknown }).message : cause
    console.error(`[${context}]`, detail ?? 'unknown error')
    return codedError(500, 'server_error', 'Something went wrong')
}
