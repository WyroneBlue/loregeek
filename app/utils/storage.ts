/**
 * Local persistence for guest state. Every key lives under `loregeek:*`.
 * The pre-rebuild keys (ck:mode, experience_mode, ck:sortBy, ck:viewMode) are
 * read once by migrateLegacyStorage() and then removed; nothing writes them again.
 *
 * Pure: the storage is passed in (defaults to window.localStorage when usable),
 * so stores and unit tests share the same code.
 */
import { EXPERIENCE_MODES, SORT_ORDERS, type ExperienceMode, type SortOrder } from '#shared/catalog'
import { fromLegacyViewOptions, VIEW3D_SETTINGS_VERSION } from './view3d'

export interface KeyValueStorage {
    getItem(key: string): string | null
    setItem(key: string, value: string): void
    removeItem(key: string): void
}

export const STORAGE_KEYS = {
    mode: 'loregeek:mode',
    order: 'loregeek:order',
    spoilerFilter: 'loregeek:spoiler-filter',
    guestBar: 'loregeek:guest-bar',
    /**
     * Target slug of the last "Direct instappen" jump (utils/jumpIn.ts). For
     * guests it is also the "Hier ben je" anchor.
     */
    jumpInTarget: 'loregeek:jump-in-target',
    /** Guest watch plan (stores/watchPlan.ts); moved into the account on login. */
    plan: 'loregeek:plan',
    /** Per-account cache of the active watch plan (plus whether it still has to be sent). */
    accountPlan: (userId: string) => `loregeek:plan:${userId}`,
    /** Guest progress (only on this device). */
    progress: 'loregeek:progress',
    /** Per-account cache of synced progress plus unsynced changes (and the "Hier ben je" anchor). */
    accountProgress: (userId: string) => `loregeek:progress:${userId}`,
    /** Per-account cache of the last "Jouw verhaal" stories (composables/useRecapStory.ts), for offline reading. */
    accountRecapStories: (userId: string) => `loregeek:recap-stories:${userId}`,
    /** Last known answer of GET /api/summary/status (whether "Jouw verhaal" is on); a cache, safe to delete. */
    aiRecaps: 'loregeek:ai-recaps',
    /** Per-account cache of earned badges (with dates), recaps read and extras found. */
    accountBadges: (userId: string) => `loregeek:badges:${userId}`,
    /** Guest discoveries of hidden extras (stores/extras.ts); moved into the account on sign-in. */
    extras: 'loregeek:extras',
    /** Per-account cache of discoveries plus the ones not sent yet. */
    accountExtras: (userId: string) => `loregeek:extras:${userId}`,
    /** Pre-rebuild extras state; read once by the extras store, then removed. */
    legacyEasterEggs: 'lorely:easter-eggs',
    /** Consecutive scenes without The Watcher (pity counter, composables/useWatcherSpawn.ts). */
    watcherMisses: 'loregeek:watcher-misses',
    /** Last good list of collectibles from the server (stores/collectibles.ts); a cache, safe to delete. */
    collectibles: 'loregeek:collectibles',
    /** Random seed of this device for the daily hunt of a guest (composables/useCollectibleHunt.ts). */
    huntSeed: 'loregeek:hunt-seed',
    migrated: 'loregeek:migrated',
    /** Onboarding step and whether it was finished (utils/onboarding.ts). */
    onboarding: 'loregeek:onboarding',
    /** Set right before a sign-in/sign-up attempt: the next sign-in merges guest data (utils/accountSession.ts). */
    mergeGuest: 'loregeek:merge-guest',
    /** Internal path to return to after an OAuth or email-link round trip. */
    authRedirect: 'loregeek:auth-redirect',
    /** E-mail address the last link was sent to (check-email page, resend). */
    pendingEmail: 'loregeek:pending-email',
    /** Interface language (one of APP_LOCALES). */
    locale: 'loregeek:locale',
    /** "Minder beweging": true/false overrides the OS preference; absent = follow the OS. */
    reducedMotion: 'loregeek:reduced-motion',
    /** The "Easter eggs" setting: on or off. */
    hiddenExtras: 'loregeek:hidden-extras',
    /** "Aftitelingsscènes" on the title page (only how many there are): on or off. */
    creditScenes: 'loregeek:credit-scenes',
    /** The journey-complete screen was shown once (shared/catalog/journey.ts). */
    journeyShown: 'loregeek:journey-complete-shown',
    /** Last good titles overlay from the database (stores/catalog.ts); a cache, safe to delete. */
    catalogOverlay: 'loregeek:catalog-overlay',
    /** 3D view settings, versioned (`v`): layouts, scene theme, graphics preset, controls, transition (utils/view3d.ts). */
    settings3d: 'loregeek:3d-settings',
    /** Slug of the last focused title in the 3D timeline ("Starten bij: Verder waar je was"). */
    lastTitle3d: 'loregeek:3d-last-title',
    /** When the "Loopt het stroef?" hint was shown (ISO time); snoozed for FPS_HINT_SNOOZE_DAYS. */
    fpsHint3d: 'loregeek:3d-fps-hint',
    /** List or 3D on /timeline. */
    timelineView: 'loregeek:timeline-view',
    /** Desktop 3D timeline: the floating "Overzicht" panel open (true) or collapsed (false). */
    timelineOverview: 'loregeek:timeline-overview',
    /** Desktop 3D timeline: the bottom island with the full scrubber ('detailed') or plain previous/next ('simple'). */
    timelineDock: 'loregeek:timeline-dock',
    /** Mobile and tablet 3D timeline: the bottom panel collapsed to previous/next only (true) or open (false). */
    timelinePanelCollapsed: 'loregeek:timeline-panel-collapsed',
    /** When the install card was dismissed (ISO time); hidden again for INSTALL_SNOOZE_DAYS. */
    installDismissed: 'loregeek:install-dismissed',
} as const

/** The nine interface languages; `ar` is right-to-left. */
export const APP_LOCALES = ['nl', 'en', 'es', 'pt', 'it', 'tr', 'ar', 'zh', 'ja'] as const
export type AppLocale = (typeof APP_LOCALES)[number]

export function isAppLocale(value: unknown): value is AppLocale {
    return typeof value === 'string' && (APP_LOCALES as readonly string[]).includes(value)
}

/** Pre-rebuild settings blob (language, reducedMotion, showEasterEggs and 3D view options). */
export const LEGACY_SETTINGS_KEY = 'lorely:settings'

export interface LegacySettingsMigration {
    locale?: AppLocale
    reducedMotion?: boolean
    hiddenExtras?: boolean
}

/**
 * Moves the old `lorely:settings` blob into `loregeek:*` keys: language,
 * reduced motion (only an explicit "on") and easter eggs fill empty keys, the
 * 3D view options (scene theme, movement, globe drag, favourite hero, and
 * particles, Watcher style and drift as the nearest graphics preset) go to
 * `loregeek:3d-settings`. The old key is removed.
 */
export function migrateLegacySettings(storage: KeyValueStorage | null): LegacySettingsMigration {
    if (!storage) return {}
    try {
        const raw = storage.getItem(LEGACY_SETTINGS_KEY)
        if (raw === null) return {}
        storage.removeItem(LEGACY_SETTINGS_KEY)
        const old = JSON.parse(raw) as Record<string, unknown>
        if (!old || typeof old !== 'object') return {}
        const result: LegacySettingsMigration = {}
        if (isAppLocale(old.language) && storage.getItem(STORAGE_KEYS.locale) === null) {
            storage.setItem(STORAGE_KEYS.locale, JSON.stringify(old.language))
            result.locale = old.language
        }
        if (old.reducedMotion === true && storage.getItem(STORAGE_KEYS.reducedMotion) === null) {
            storage.setItem(STORAGE_KEYS.reducedMotion, 'true')
            result.reducedMotion = true
        }
        if (typeof old.showEasterEggs === 'boolean' && storage.getItem(STORAGE_KEYS.hiddenExtras) === null) {
            storage.setItem(STORAGE_KEYS.hiddenExtras, JSON.stringify(old.showEasterEggs))
            result.hiddenExtras = old.showEasterEggs
        }
        const view = fromLegacyViewOptions(old)
        if (Object.keys(view).length > 0 && storage.getItem(STORAGE_KEYS.settings3d) === null) {
            storage.setItem(STORAGE_KEYS.settings3d, JSON.stringify({ v: VIEW3D_SETTINGS_VERSION, ...view }))
        }
        return result
    }
    catch {
        return {}
    }
}

/** Storage that can list its keys (window.localStorage / sessionStorage). */
export interface ListableStorage extends KeyValueStorage {
    readonly length: number
    key(index: number): string | null
}

/**
 * Removes every `loregeek:*` key (after deleting the account). Returns the
 * removed keys. Other origins' or libraries' keys are left alone.
 */
export function clearAppStorage(storage: ListableStorage | null): string[] {
    if (!storage) return []
    const keys: string[] = []
    try {
        for (let i = 0; i < storage.length; i++) {
            const key = storage.key(i)
            if (key && (key.startsWith('loregeek:') || key === LEGACY_SETTINGS_KEY)) keys.push(key)
        }
        for (const key of keys) storage.removeItem(key)
    }
    catch {
        // Storage became unavailable: nothing more to clear.
    }
    return keys
}

/**
 * Sign-out on a shared device: removes every per-account key
 * (`loregeek:<name>:<userId>`: progress, plan, badges, ...), so the next
 * person never sees someone else's history. Device preferences (language,
 * reduced motion, spoiler filter, order, mode), guest state and the public
 * catalogue overlay cache stay. Returns the removed keys.
 */
export function clearAccountStorage(storage: ListableStorage | null, userId: string | null | undefined): string[] {
    if (!storage || !userId) return []
    const keys: string[] = []
    try {
        for (let i = 0; i < storage.length; i++) {
            const key = storage.key(i)
            if (key && key.startsWith('loregeek:') && key.endsWith(`:${userId}`)) keys.push(key)
        }
        for (const key of keys) storage.removeItem(key)
    }
    catch {
        // Storage became unavailable: nothing more to clear.
    }
    return keys
}

/**
 * Everything sign-out clears besides the per-account keys: the e-mail address
 * a link was last sent to (sessionStorage, check-email page). Returns the removed keys.
 */
export function clearSignOutStorage(local: ListableStorage | null, session: KeyValueStorage | null, userId: string | null | undefined): string[] {
    const removed = clearAccountStorage(local, userId)
    try {
        if (session && session.getItem(STORAGE_KEYS.pendingEmail) !== null) {
            session.removeItem(STORAGE_KEYS.pendingEmail)
            removed.push(STORAGE_KEYS.pendingEmail)
        }
    }
    catch {
        // sessionStorage unavailable: nothing to clear.
    }
    return removed
}

/** Pre-rebuild keys, read once and then deleted. */
export const LEGACY_KEYS = ['ck:mode', 'experience_mode', 'ck:sortBy', 'ck:viewMode'] as const

/**
 * Keys of retired features, deleted on start. The old SpoilerGuard sync
 * (phase 13, replaced by a link to the SpoilerGuard website on 2026-11-27)
 * wrote the phone-protection choices and the record of synced titles.
 */
export const RETIRED_KEYS = ['loregeek:phone-protection', 'loregeek:spoilerguard-synced'] as const

/**
 * Removes RETIRED_KEYS. Not behind the `loregeek:migrated` flag, because
 * existing installs already have that flag; removing a missing key is a
 * no-op, so after the first run this does nothing. Returns the removed keys.
 */
export function removeRetiredKeys(storage: KeyValueStorage | null): string[] {
    if (!storage) return []
    const removed: string[] = []
    try {
        for (const key of RETIRED_KEYS) {
            if (storage.getItem(key) === null) continue
            storage.removeItem(key)
            removed.push(key)
        }
    }
    catch {
        // Storage became unavailable: try again on the next start.
    }
    return removed
}

/** localStorage when it exists and accepts writes (private mode can throw), else null. */
export function getStorage(): KeyValueStorage | null {
    try {
        const storage = (globalThis as { localStorage?: KeyValueStorage }).localStorage
        if (!storage) return null
        const probe = 'loregeek:probe'
        storage.setItem(probe, '1')
        storage.removeItem(probe)
        return storage
    }
    catch {
        return null
    }
}

export function readJson<T>(storage: KeyValueStorage | null, key: string, fallback: T): T {
    if (!storage) return fallback
    try {
        const raw = storage.getItem(key)
        return raw === null ? fallback : (JSON.parse(raw) as T)
    }
    catch {
        return fallback
    }
}

export function writeJson(storage: KeyValueStorage | null, key: string, value: unknown): void {
    if (!storage) return
    try {
        storage.setItem(key, JSON.stringify(value))
    }
    catch {
        // Quota or privacy mode: progress stays in memory for this session.
    }
}

export function removeKey(storage: KeyValueStorage | null, key: string): void {
    try {
        storage?.removeItem(key)
    }
    catch {
        // ignore
    }
}

export function isExperienceMode(value: unknown): value is ExperienceMode {
    return typeof value === 'string' && (EXPERIENCE_MODES as readonly string[]).includes(value)
}

export function isSortOrder(value: unknown): value is SortOrder {
    return typeof value === 'string' && (SORT_ORDERS as readonly string[]).includes(value)
}

/** Old timeline sort values: 'phase' and 'chronological' were release order, 'story' stays. */
function legacyOrder(value: string | null): SortOrder | undefined {
    if (value === 'story') return 'story'
    if (value === 'phase' || value === 'chronological') return 'release'
    return undefined
}

export interface LegacyMigration {
    mode?: ExperienceMode
    order?: SortOrder
}

/**
 * One-time read of the pre-rebuild keys. Values only fill `loregeek:*` keys
 * that are still empty; the old keys are removed afterwards and the
 * `loregeek:migrated` flag makes every later call a no-op.
 */
export function migrateLegacyStorage(storage: KeyValueStorage | null): LegacyMigration {
    if (!storage) return {}
    try {
        if (storage.getItem(STORAGE_KEYS.migrated) !== null) return {}
        const result: LegacyMigration = {}
        // ck:mode was written by the timeline and onboarding, experience_mode by the old store.
        const oldMode = [storage.getItem('ck:mode'), storage.getItem('experience_mode')].find(isExperienceMode)
        if (oldMode && storage.getItem(STORAGE_KEYS.mode) === null) {
            storage.setItem(STORAGE_KEYS.mode, JSON.stringify(oldMode))
            result.mode = oldMode
        }
        const oldOrder = legacyOrder(storage.getItem('ck:sortBy'))
        if (oldOrder && storage.getItem(STORAGE_KEYS.order) === null) {
            storage.setItem(STORAGE_KEYS.order, JSON.stringify(oldOrder))
            result.order = oldOrder
        }
        for (const key of LEGACY_KEYS) storage.removeItem(key)
        storage.setItem(STORAGE_KEYS.migrated, '1')
        return result
    }
    catch {
        return {}
    }
}
