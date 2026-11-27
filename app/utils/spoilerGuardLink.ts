/**
 * SpoilerGuard is a separate product with its own website, where people pick
 * the browser extension or the Android app. Loregeek only links to it: no
 * data is exchanged (docs/build-plan.md, user decision 2026-11-27).
 */

/** app_config key with the SpoilerGuard website URL (jsonb string, "" = coming soon). */
export const SPOILERGUARD_URL_KEY = 'spoilerguard_url'

/**
 * The website URL from app_config, or null ("Binnenkort beschikbaar") when it
 * is missing, empty or not an https URL.
 */
export function normalizeSpoilerGuardUrl(value: unknown): string | null {
    if (typeof value !== 'string') return null
    const url = value.trim()
    if (!url) return null
    try {
        const parsed = new URL(url)
        return parsed.protocol === 'https:' ? parsed.toString() : null
    }
    catch {
        return null
    }
}
