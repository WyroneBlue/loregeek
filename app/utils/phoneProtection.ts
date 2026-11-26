/**
 * "Spoilers op je telefoon": UI state rules (ga4Vw, T3LI4R, eTuRM, Uo70z, cyArJ).
 * Pure, so the gating is unit-tested without a device.
 */
import type { NativePlatform } from '~/plugins/native/platform'
import type { SpoilerGuardStatus } from '~/plugins/native/spoilerGuard'

/**
 * - hidden: web or iOS, nothing is shown.
 * - loading: Android, status not known yet.
 * - not-installed: eTuRM.
 * - outdated: installed, but too old for the integration (eTuRM with update copy).
 * - revoked: the user switched Loregeek off inside SpoilerGuard.
 * - service-off: Uo70z.
 * - active: T3LI4R.
 */
export type PhoneProtectionState = 'hidden' | 'loading' | 'not-installed' | 'outdated' | 'revoked' | 'service-off' | 'active'

export function phoneProtectionState(platform: NativePlatform, status: SpoilerGuardStatus | null): PhoneProtectionState {
    if (platform !== 'android') return 'hidden'
    if (!status) return 'loading'
    if (!status.installed) return 'not-installed'
    if (!status.supported) return 'outdated'
    if (!status.authorized) return 'revoked'
    if (!status.serviceEnabled) return 'service-off'
    return 'active'
}

/** States in which titles can be handed to SpoilerGuard (it stores them while the service is off). */
export function canSync(state: PhoneProtectionState): boolean {
    return state === 'active' || state === 'service-off'
}

/**
 * app_config.spoilerguard_download_url: a jsonb string. Empty, missing or not
 * an http(s) URL means "Nog niet openbaar beschikbaar" (null).
 */
export function normalizeDownloadUrl(value: unknown): string | null {
    if (typeof value !== 'string') return null
    const url = value.trim()
    if (!url) return null
    try {
        const parsed = new URL(url)
        return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null
    }
    catch {
        return null
    }
}
