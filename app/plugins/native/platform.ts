/**
 * Platform gating for the native (Capacitor) features of phase 13.
 *
 * Everything SpoilerGuard-related exists only on Android; web and iOS never
 * show or schedule any of it. Not a Nuxt plugin: files in app/plugins/<dir>/
 * are only auto-registered when named index.ts, so these modules are
 * imported explicitly.
 *
 * E2E hook: builds with LOREGEEK_DEV_PAGES=1 (runtimeConfig.public.nativeStub)
 * honour `window.__LOREGEEK_NATIVE_STUB__`, so Playwright can render the
 * Android screens with a stubbed plugin. Production builds ignore it.
 */
import { Capacitor } from '@capacitor/core'
import type { SpoilerGuardStatus } from './spoilerGuard'
import type { WidgetPayload } from '~/utils/widgetPayload'

export type NativePlatform = 'android' | 'ios' | 'web'

export interface NativeStub {
    platform?: NativePlatform
    /** Status returned by the web SpoilerGuard implementation. */
    spoilerGuard?: Partial<SpoilerGuardStatus>
    /** Every plugin call made through the web implementations (for assertions). */
    calls?: Array<{ plugin: string, method: string, args: unknown }>
    /** Last widget payload sent through the web WidgetBridge. */
    widget?: WidgetPayload
}

declare global {
    interface Window {
        __LOREGEEK_NATIVE_STUB__?: NativeStub
    }
}

/** True when this build may read the E2E stub (dev pages / E2E builds only). */
function stubAllowed(): boolean {
    try {
        return useRuntimeConfig().public.nativeStub === true
    }
    catch {
        return false
    }
}

/** The E2E stub, or null outside E2E builds. */
export function nativeStub(): NativeStub | null {
    if (typeof window === 'undefined' || !window.__LOREGEEK_NATIVE_STUB__) return null
    return stubAllowed() ? window.__LOREGEEK_NATIVE_STUB__ : null
}

/** Resolves the platform from Capacitor, with an optional override (stub). */
export function resolvePlatform(capacitorPlatform: string, override?: NativePlatform | null): NativePlatform {
    const value = override ?? capacitorPlatform
    return value === 'android' || value === 'ios' ? value : 'web'
}

export function nativePlatform(): NativePlatform {
    return resolvePlatform(Capacitor.getPlatform(), nativeStub()?.platform ?? null)
}

/** SpoilerGuard, the widget bridge and local plan reminders: Android only. */
export function isAndroidApp(): boolean {
    return nativePlatform() === 'android'
}

/** Records a call made through a web implementation into the E2E stub. */
export function recordStubCall(plugin: string, method: string, args: unknown): void {
    const stub = nativeStub()
    if (!stub) return
    stub.calls ??= []
    stub.calls.push({ plugin, method, args })
}
