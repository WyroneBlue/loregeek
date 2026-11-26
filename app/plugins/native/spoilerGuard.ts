/**
 * SpoilerGuard bridge (local Capacitor plugin, Android implementation in
 * android/app/src/main/java/com/loregeek/mcu/plugins/SpoilerGuardPlugin.java).
 * The contract with the SpoilerGuard app is docs/spoilerguard-contract.md.
 *
 * Every method resolves; nothing rejects when SpoilerGuard is missing or too
 * old. The web implementation (web, iOS, tests) reports "not installed",
 * unless the E2E stub supplies a status.
 */
import { registerPlugin, WebPlugin } from '@capacitor/core'
import { nativeStub, recordStubCall } from './platform'

export interface SpoilerGuardStatus {
    /** com.spoilerguard is installed. */
    installed: boolean
    /** It speaks the integration protocol (has the provider and a known version). */
    supported: boolean
    /** Its accessibility service is on (otherwise nothing is blocked). */
    serviceEnabled: boolean
    /** Loregeek may write titles (signature pin passed and the user did not switch it off). */
    authorized: boolean
    /** SpoilerGuard's versionName, null when not installed. */
    version: string | null
    /** Protocol version SpoilerGuard reports, null without support. */
    protocolVersion: number | null
}

export const NOT_INSTALLED: SpoilerGuardStatus = {
    installed: false,
    supported: false,
    serviceEnabled: false,
    authorized: false,
    version: null,
    protocolVersion: null,
}

export type SpoilerGuardTitleType = 'movie' | 'series' | 'other'

/** One UPSERT_TITLE entry (contract section 3.2). */
export interface SpoilerGuardTitle {
    /** Caller-scoped id: the title slug. */
    id: string
    name: string
    type: SpoilerGuardTitleType
    keywords: string[]
    disabledKeywords: string[]
    /** Epoch millis of the release day (local midnight), or null. */
    releaseAt: number | null
    expiresAt: number | null
    watched: boolean
    watchedAt: number | null
    deepLink: string
}

export interface SpoilerGuardWatchedItem {
    id: string
    watched: boolean
    watchedAt: number | null
}

export interface SpoilerGuardItemResult {
    id: string
    ok: boolean
    error?: string
}

export interface SpoilerGuardResult {
    ok: boolean
    /** `unsupported` when SpoilerGuard is missing or too old (nothing was sent). */
    error?: string
    results?: SpoilerGuardItemResult[]
}

export interface SpoilerGuardPlugin {
    getStatus(): Promise<SpoilerGuardStatus>
    upsertTitle(options: { titles: SpoilerGuardTitle[] }): Promise<SpoilerGuardResult>
    setWatched(options: { items: SpoilerGuardWatchedItem[] }): Promise<SpoilerGuardResult>
    removeTitle(options: { ids: string[] }): Promise<SpoilerGuardResult>
    /** Opens SpoilerGuard ("Open SpoilerGuard", "Aanzetten in SpoilerGuard"). */
    openApp(): Promise<{ opened: boolean }>
}

/** Web / iOS: SpoilerGuard does not exist there; the E2E stub can override the status. */
export class SpoilerGuardWeb extends WebPlugin implements SpoilerGuardPlugin {
    async getStatus(): Promise<SpoilerGuardStatus> {
        const stub = nativeStub()?.spoilerGuard
        return stub ? { ...NOT_INSTALLED, ...stub } : { ...NOT_INSTALLED }
    }

    private async write(method: string, args: unknown, ids: string[]): Promise<SpoilerGuardResult> {
        recordStubCall('SpoilerGuard', method, args)
        const status = await this.getStatus()
        if (!status.installed || !status.supported) return { ok: false, error: 'unsupported' }
        return { ok: true, results: ids.map(id => ({ id, ok: true })) }
    }

    upsertTitle(options: { titles: SpoilerGuardTitle[] }): Promise<SpoilerGuardResult> {
        return this.write('upsertTitle', options, options.titles.map(title => title.id))
    }

    setWatched(options: { items: SpoilerGuardWatchedItem[] }): Promise<SpoilerGuardResult> {
        return this.write('setWatched', options, options.items.map(item => item.id))
    }

    removeTitle(options: { ids: string[] }): Promise<SpoilerGuardResult> {
        return this.write('removeTitle', options, options.ids)
    }

    async openApp(): Promise<{ opened: boolean }> {
        recordStubCall('SpoilerGuard', 'openApp', {})
        return { opened: false }
    }
}

export const SpoilerGuard = registerPlugin<SpoilerGuardPlugin>('SpoilerGuard', {
    web: () => new SpoilerGuardWeb(),
})
