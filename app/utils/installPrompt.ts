/**
 * Visibility rules for the "Zet Loregeek op je beginscherm" card (cErMu).
 * Pure: the browser facts are passed in, so the rules are unit-tested.
 */

/** After a dismissal the card stays away this long. */
export const INSTALL_SNOOZE_DAYS = 30

export type InstallMode = 'prompt' | 'ios'

export interface InstallContext {
    /** Running as an installed app (display-mode: standalone, iOS navigator.standalone) or in the native shell. */
    installed: boolean
    /** A `beforeinstallprompt` event was captured (Android, desktop Chrome/Edge). */
    canPrompt: boolean
    /** iPhone/iPad Safari, which has no install event: show the manual steps. */
    ios: boolean
    /** ISO time of the last dismissal, if any. */
    dismissedAt: string | null
    now: Date
}

export function isSnoozed(dismissedAt: string | null, now: Date): boolean {
    if (!dismissedAt) return false
    const at = Date.parse(dismissedAt)
    if (Number.isNaN(at)) return false
    return now.getTime() - at < INSTALL_SNOOZE_DAYS * 86_400_000
}

/** Which flavour of the card to show, or null for none. Never when installed or snoozed. */
export function installMode(context: InstallContext): InstallMode | null {
    if (context.installed || isSnoozed(context.dismissedAt, context.now)) return null
    if (context.canPrompt) return 'prompt'
    if (context.ios) return 'ios'
    return null
}

/** iPhone, iPad (also iPadOS posing as a Mac) in a browser that can add to the home screen. */
export function isIosDevice(userAgent: string, platform: string, maxTouchPoints: number): boolean {
    if (/iPhone|iPad|iPod/.test(userAgent)) return true
    return platform === 'MacIntel' && maxTouchPoints > 1
}
