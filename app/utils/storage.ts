/**
 * Local persistence for guest state. Every key lives under `loregeek:*`.
 * The pre-rebuild keys (ck:mode, experience_mode, ck:sortBy, ck:viewMode) are
 * read once by migrateLegacyStorage() and then removed; nothing writes them again.
 *
 * Pure: the storage is passed in (defaults to window.localStorage when usable),
 * so stores and unit tests share the same code.
 */
import { EXPERIENCE_MODES, SORT_ORDERS, type ExperienceMode, type SortOrder } from '#shared/catalog'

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
    /** Target slug of the last "Direct instappen" jump (phase 6 sets it; the recap reads it). */
    jumpInTarget: 'loregeek:jump-in-target',
    /** Guest progress (only on this device). */
    progress: 'loregeek:progress',
    /** Per-account cache of synced progress plus unsynced changes. */
    accountProgress: (userId: string) => `loregeek:progress:${userId}`,
    migrated: 'loregeek:migrated',
    /** Onboarding step and whether it was finished (utils/onboarding.ts). */
    onboarding: 'loregeek:onboarding',
    /** Set right before a sign-in/sign-up attempt: the next sign-in merges guest data (utils/accountSession.ts). */
    mergeGuest: 'loregeek:merge-guest',
    /** Internal path to return to after an OAuth or email-link round trip. */
    authRedirect: 'loregeek:auth-redirect',
    /** E-mail address the last link was sent to (check-email page, resend). */
    pendingEmail: 'loregeek:pending-email',
} as const

/** Pre-rebuild keys, read once and then deleted. */
export const LEGACY_KEYS = ['ck:mode', 'experience_mode', 'ck:sortBy', 'ck:viewMode'] as const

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
