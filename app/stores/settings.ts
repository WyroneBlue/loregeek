/**
 * Viewing settings that work without an account: experience mode (one stored
 * mode, `loregeek:mode`), order, the spoiler filter, the guest info bar, and
 * the device settings from /settings (language, "Minder beweging",
 * "Easter eggs").
 * When signed in, mode and spoiler filter are mirrored to the profile through
 * an attached remote (see plugins/progress-sync.client.ts).
 */
import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { ExperienceMode, SortOrder } from '#shared/catalog'
import {
    getStorage,
    isAppLocale,
    isExperienceMode,
    migrateLegacySettings,
    type AppLocale,
    isSortOrder,
    migrateLegacyStorage,
    removeRetiredKeys,
    readJson,
    removeKey,
    STORAGE_KEYS,
    writeJson,
    type KeyValueStorage,
} from '~/utils/storage'

export const DEFAULT_MODE: ExperienceMode = 'in_depth'
export const DEFAULT_ORDER: SortOrder = 'release'
/** Matches i18n defaultLocale in nuxt.config.ts. */
export const DEFAULT_LOCALE: AppLocale = 'en'

/** The guest info bar comes back after this many ticks once dismissed. */
export const GUEST_BAR_RETURN_TICKS = 5

export interface SettingsRemote {
    saveMode(mode: ExperienceMode): Promise<void>
    saveSpoilerFilter(on: boolean): Promise<void>
}

interface GuestBarState {
    /** Tick count at the moment the bar was dismissed; null = never dismissed. */
    dismissedAtTick: number | null
}

export const useSettingsStore = defineStore('settings', () => {
    const mode = ref<ExperienceMode>(DEFAULT_MODE)
    const order = ref<SortOrder>(DEFAULT_ORDER)
    const spoilerFilter = ref(true)
    const guestBarDismissedAtTick = ref<number | null>(null)
    /**
     * Target of the last "Direct instappen" jump (set by the jump-in flow in
     * phase 6). That title's recap opens on "Alleen gemist" while it is also
     * the "Hier ben je" anchor; everywhere else the recap opens on "Voor mij".
     */
    const jumpInTarget = ref<string | null>(null)
    /**
     * True once this device holds a mode / spoiler choice of its own (picked
     * in onboarding or settings, or copied from an account). Only explicit
     * guest choices are carried into an account on sign-in.
     */
    const modeExplicit = ref(false)
    const spoilerFilterExplicit = ref(false)
    /** Interface language; applied by plugins/i18n-sync.client.ts. */
    const locale = ref<AppLocale>(DEFAULT_LOCALE)
    /**
     * "Minder beweging": true/false overrides the OS preference, null follows
     * it. Mirrored onto <html data-reduced-motion> (plugins/reduced-motion.client.ts).
     */
    const reducedMotion = ref<boolean | null>(null)
    /** The "Easter eggs" setting (Infinity Stones, The Watcher, Stan Lee); the UI never names them before they are found. */
    const hiddenExtras = ref(true)
    /** Shows how many credit scenes a title has (never what happens in them). */
    const creditScenes = ref(true)
    const hydrated = ref(false)

    let storage: KeyValueStorage | null = null
    let remote: SettingsRemote | null = null

    function hydrate(target: KeyValueStorage | null = getStorage()): void {
        storage = target
        migrateLegacyStorage(storage)
        migrateLegacySettings(storage)
        removeRetiredKeys(storage)
        const storedMode = readJson<unknown>(storage, STORAGE_KEYS.mode, null)
        const storedOrder = readJson<unknown>(storage, STORAGE_KEYS.order, null)
        mode.value = isExperienceMode(storedMode) ? storedMode : DEFAULT_MODE
        modeExplicit.value = isExperienceMode(storedMode)
        order.value = isSortOrder(storedOrder) ? storedOrder : DEFAULT_ORDER
        const storedSpoiler = readJson<unknown>(storage, STORAGE_KEYS.spoilerFilter, null)
        spoilerFilter.value = storedSpoiler !== false
        spoilerFilterExplicit.value = typeof storedSpoiler === 'boolean'
        guestBarDismissedAtTick.value = readJson<GuestBarState>(storage, STORAGE_KEYS.guestBar, { dismissedAtTick: null }).dismissedAtTick
        const storedJump = readJson<unknown>(storage, STORAGE_KEYS.jumpInTarget, null)
        jumpInTarget.value = typeof storedJump === 'string' && storedJump ? storedJump : null
        const storedLocale = readJson<unknown>(storage, STORAGE_KEYS.locale, null)
        locale.value = isAppLocale(storedLocale) ? storedLocale : DEFAULT_LOCALE
        const storedMotion = readJson<unknown>(storage, STORAGE_KEYS.reducedMotion, null)
        reducedMotion.value = typeof storedMotion === 'boolean' ? storedMotion : null
        hiddenExtras.value = readJson<unknown>(storage, STORAGE_KEYS.hiddenExtras, true) !== false
        creditScenes.value = readJson<unknown>(storage, STORAGE_KEYS.creditScenes, true) !== false
        hydrated.value = true
    }

    function attachRemote(next: SettingsRemote | null): void {
        remote = next
    }

    function setMode(next: ExperienceMode): void {
        if (next === mode.value && modeExplicit.value) return
        mode.value = next
        modeExplicit.value = true
        writeJson(storage, STORAGE_KEYS.mode, next)
        remote?.saveMode(next).catch(() => {})
    }

    function setOrder(next: SortOrder): void {
        order.value = next
        writeJson(storage, STORAGE_KEYS.order, next)
    }

    function setSpoilerFilter(on: boolean): void {
        if (on === spoilerFilter.value && spoilerFilterExplicit.value) return
        spoilerFilter.value = on
        spoilerFilterExplicit.value = true
        writeJson(storage, STORAGE_KEYS.spoilerFilter, on)
        remote?.saveSpoilerFilter(on).catch(() => {})
    }

    /** Account values win on sign-in (the profile is the stored mode for that account). */
    function applyAccount(values: { mode?: ExperienceMode, spoilerFilter?: boolean }): void {
        if (values.mode) {
            mode.value = values.mode
            modeExplicit.value = true
            writeJson(storage, STORAGE_KEYS.mode, values.mode)
        }
        if (values.spoilerFilter !== undefined) {
            spoilerFilter.value = values.spoilerFilter
            spoilerFilterExplicit.value = true
            writeJson(storage, STORAGE_KEYS.spoilerFilter, values.spoilerFilter)
        }
    }

    function setJumpInTarget(slug: string | null): void {
        jumpInTarget.value = slug
        if (slug) writeJson(storage, STORAGE_KEYS.jumpInTarget, slug)
        else removeKey(storage, STORAGE_KEYS.jumpInTarget)
    }

    function setLocale(next: AppLocale): void {
        locale.value = next
        writeJson(storage, STORAGE_KEYS.locale, next)
    }

    /** Explicit choice from the settings toggle; it overrides the OS preference. */
    function setReducedMotion(on: boolean): void {
        reducedMotion.value = on
        writeJson(storage, STORAGE_KEYS.reducedMotion, on)
    }

    function setHiddenExtras(on: boolean): void {
        hiddenExtras.value = on
        writeJson(storage, STORAGE_KEYS.hiddenExtras, on)
    }

    function setCreditScenes(on: boolean): void {
        creditScenes.value = on
        writeJson(storage, STORAGE_KEYS.creditScenes, on)
    }

    function dismissGuestBar(tickCount: number): void {
        guestBarDismissedAtTick.value = tickCount
        writeJson(storage, STORAGE_KEYS.guestBar, { dismissedAtTick: tickCount } satisfies GuestBarState)
    }

    /** Shown until dismissed, and again once the guest has ticked 5 more titles. */
    function isGuestBarVisible(tickCount: number): boolean {
        const dismissedAt = guestBarDismissedAtTick.value
        return dismissedAt === null || tickCount - dismissedAt >= GUEST_BAR_RETURN_TICKS
    }

    return {
        mode,
        order,
        spoilerFilter,
        guestBarDismissedAtTick,
        jumpInTarget,
        modeExplicit,
        spoilerFilterExplicit,
        locale,
        reducedMotion,
        hiddenExtras,
        creditScenes,
        hydrated,
        hydrate,
        attachRemote,
        setMode,
        setOrder,
        setSpoilerFilter,
        applyAccount,
        setJumpInTarget,
        setLocale,
        setReducedMotion,
        setHiddenExtras,
        setCreditScenes,
        dismissGuestBar,
        isGuestBarVisible,
    }
})
