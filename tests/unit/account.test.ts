import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import {
    avatarImageUrl,
    buildAccountExport,
    deleteAccountBodySchema,
    deleteConfirmationTarget,
    EXPORT_DATA_KEYS,
    exportFileName,
    isAvatarPath,
    isDeleteConfirmationValid,
    posterPathFromUrl,
    USER_EXPORT_TABLES,
} from '#shared/account'
import { isJourneyComplete, shouldOpenJourneyComplete, titlesForMode, type WatchStatus } from '#shared/catalog'
import { mcuTitles } from '~/data/catalog'
import { useSettingsStore } from '~/stores/settings'
import { clearAppStorage, LEGACY_SETTINGS_KEY, migrateLegacySettings, STORAGE_KEYS, type ListableStorage } from '~/utils/storage'

const MIGRATIONS = resolve(import.meta.dirname, '../../supabase/migrations')

/** Every table in the migrations with a column that references profiles(id) (one user's rows). */
function userTablesFromMigrations(): Set<string> {
    const tables = new Set<string>()
    for (const file of readdirSync(MIGRATIONS).filter(f => f.endsWith('.sql'))) {
        const sql = readFileSync(join(MIGRATIONS, file), 'utf8')
        for (const match of sql.matchAll(/create table if not exists (\w+) \(([\s\S]*?)\n\);/g)) {
            if (/\w+ uuid (?:not null |primary key )?references (?:profiles|auth\.users)\(id\)/.test(match[2]!)) tables.add(match[1]!)
        }
    }
    return tables
}

class MemoryStorage implements ListableStorage {
    private map = new Map<string, string>()
    get length() {
        return this.map.size
    }

    key(index: number) {
        return [...this.map.keys()][index] ?? null
    }

    getItem(key: string) {
        return this.map.get(key) ?? null
    }

    setItem(key: string, value: string) {
        this.map.set(key, value)
    }

    removeItem(key: string) {
        this.map.delete(key)
    }

    keys() {
        return [...this.map.keys()]
    }
}

describe('account export payload', () => {
    const payload = buildAccountExport({
        exportedAt: '2026-11-26T10:00:00.000Z',
        account: { id: 'u1', email: 'sam@example.com', createdAt: '2026-07-01T00:00:00Z' },
        profile: { id: 'u1', username: 'sam_kijkt' },
        friends: [{ user_id: 'u1', friend_id: 'u2', status: 'pending' }],
        tables: {
            progress: [{ user_id: 'u1', title_id: 1, status: 'watched' }],
            push_subscriptions: [{ id: 5, user_id: 'u1', platform: 'android', token: 'secret-device-token' }],
        },
    })

    it('has every user table key, even without rows', () => {
        expect(Object.keys(payload.data).sort()).toEqual([...EXPORT_DATA_KEYS].sort())
        for (const { key } of USER_EXPORT_TABLES) expect(Array.isArray(payload.data[key])).toBe(true)
        expect(payload.data.reviews).toEqual([])
        expect(payload.data.progress).toHaveLength(1)
        expect(payload.data.friends).toHaveLength(1)
        expect(payload.account.email).toBe('sam@example.com')
        expect(payload.format).toBe('loregeek-account-export')
    })

    it('covers every table in the migrations that references profiles or auth.users (deleted user leaves no rows unexported)', () => {
        // profiles is exported as `profile`; ai_requests references auth.users directly.
        const exported = new Set<string>([...USER_EXPORT_TABLES.map(t => t.table), 'friends', 'profiles'])
        const fromSql = userTablesFromMigrations()
        // admin_audit_log keeps the row (admin_id on delete set null): an admin's audit trail, not user data.
        fromSql.delete('admin_audit_log')
        expect(fromSql.size).toBeGreaterThanOrEqual(16)
        expect([...fromSql].filter(table => !exported.has(table)), 'user tables missing from the export').toEqual([])
    })

    it('never exports push tokens', () => {
        expect(payload.data.push_subscriptions).toEqual([{ id: 5, user_id: 'u1', platform: 'android' }])
        expect(JSON.stringify(payload)).not.toContain('secret-device-token')
    })

    it('names the download after the export date', () => {
        expect(exportFileName('2026-11-26T10:00:00.000Z')).toBe('loregeek-export-2026-11-26.json')
    })
})

describe('delete-account confirmation', () => {
    const withUsername = { username: 'sam_kijkt', email: 'sam@example.com' }
    const withoutUsername = { username: null, email: 'Sam@Example.com' }

    it('needs the username when there is one (case and "@" tolerant)', () => {
        expect(deleteConfirmationTarget(withUsername)).toBe('sam_kijkt')
        expect(isDeleteConfirmationValid('sam_kijkt', withUsername)).toBe(true)
        expect(isDeleteConfirmationValid('  @SAM_kijkt ', withUsername)).toBe(true)
        expect(isDeleteConfirmationValid('sam@example.com', withUsername)).toBe(false)
        expect(isDeleteConfirmationValid('sam_kijk', withUsername)).toBe(false)
        expect(isDeleteConfirmationValid('', withUsername)).toBe(false)
    })

    it('falls back to the e-mail address without a username', () => {
        expect(deleteConfirmationTarget(withoutUsername)).toBe('sam@example.com')
        expect(isDeleteConfirmationValid('sam@example.com', withoutUsername)).toBe(true)
        expect(isDeleteConfirmationValid('@sam@example.com', withoutUsername)).toBe(false)
    })

    it('rejects everything when there is nothing to compare with', () => {
        expect(isDeleteConfirmationValid('anything', { username: null, email: null })).toBe(false)
    })

    it('validates the request body with Zod', () => {
        expect(deleteAccountBodySchema.safeParse({ confirmation: 'sam_kijkt' }).success).toBe(true)
        expect(deleteAccountBodySchema.safeParse({ confirmation: '   ' }).success).toBe(false)
        expect(deleteAccountBodySchema.safeParse({}).success).toBe(false)
        expect(deleteAccountBodySchema.safeParse({ confirmation: 'x'.repeat(400) }).success).toBe(false)
    })
})

describe('avatar = TMDB poster path (profiles_avatar_url_check)', () => {
    it('accepts only "/<alnum>.jpg"', () => {
        expect(isAvatarPath('/78lPtwv72eTNqFW9COBYI0dWDJa.jpg')).toBe(true)
        expect(isAvatarPath('78lPtwv72eTNqFW9COBYI0dWDJa.jpg')).toBe(false)
        expect(isAvatarPath('/abc.png')).toBe(false)
        expect(isAvatarPath('/../etc/passwd.jpg')).toBe(false)
        expect(isAvatarPath('https://image.tmdb.org/t/p/w500/abc.jpg')).toBe(false)
        expect(isAvatarPath('/a b.jpg')).toBe(false)
        expect(isAvatarPath(null)).toBe(false)
    })

    it('derives the path from a TMDB poster URL and back', () => {
        expect(posterPathFromUrl('https://image.tmdb.org/t/p/w500/78lPtwv72eTNqFW9COBYI0dWDJa.jpg')).toBe('/78lPtwv72eTNqFW9COBYI0dWDJa.jpg')
        expect(posterPathFromUrl('https://evil.example/t/p/w500/abc.jpg')).toBeNull()
        expect(posterPathFromUrl(null)).toBeNull()
        expect(avatarImageUrl('/abc.jpg', 'w185')).toBe('https://image.tmdb.org/t/p/w185/abc.jpg')
        expect(avatarImageUrl('javascript:alert(1)')).toBeNull()
    })

    it('every bundled poster yields a valid avatar path', () => {
        const withPoster = mcuTitles.filter(title => title.poster_url)
        expect(withPoster.length).toBeGreaterThan(50)
        for (const title of withPoster) expect(isAvatarPath(posterPathFromUrl(title.poster_url)), title.slug).toBe(true)
    })
})

describe('journey complete (Hoofdverhaal, 67 titles)', () => {
    const main = titlesForMode(mcuTitles, 'in_depth')
    const allWatched = new Map<string, WatchStatus>(main.map(title => [title.slug, 'watched']))

    it('needs every one of the 67 titles watched; skipped does not count', () => {
        expect(main).toHaveLength(67)
        expect(isJourneyComplete(mcuTitles, allWatched)).toBe(true)
        const oneSkipped = new Map(allWatched)
        oneSkipped.set(main[0]!.slug, 'skipped')
        expect(isJourneyComplete(mcuTitles, oneSkipped)).toBe(false)
        const oneMissing = new Map(allWatched)
        oneMissing.delete(main[66]!.slug)
        expect(isJourneyComplete(mcuTitles, oneMissing)).toBe(false)
    })

    it('opens once, on the tick that completes it', () => {
        expect(shouldOpenJourneyComplete({ wasComplete: false, isComplete: true, alreadyShown: false })).toBe(true)
        // Already shown before: never again.
        expect(shouldOpenJourneyComplete({ wasComplete: false, isComplete: true, alreadyShown: true })).toBe(false)
        // Boot or sync (no settled baseline) with a finished journey: no automatic screen.
        expect(shouldOpenJourneyComplete({ wasComplete: null, isComplete: true, alreadyShown: false })).toBe(false)
        // Still complete, or not complete: nothing to open.
        expect(shouldOpenJourneyComplete({ wasComplete: true, isComplete: true, alreadyShown: false })).toBe(false)
        expect(shouldOpenJourneyComplete({ wasComplete: false, isComplete: false, alreadyShown: false })).toBe(false)
    })
})

describe('local storage: legacy settings and clearing after delete', () => {
    it('moves lorely:settings into loregeek:* keys once (graphics from the fields present only)', () => {
        const storage = new MemoryStorage()
        storage.setItem(LEGACY_SETTINGS_KEY, JSON.stringify({ language: 'ar', reducedMotion: true, showEasterEggs: false, theme: 'asgard', layoutDrift: true, scrollBehavior: 'free', particleDensity: 'high' }))
        expect(migrateLegacySettings(storage)).toEqual({ locale: 'ar', reducedMotion: true, hiddenExtras: false })
        expect(storage.getItem(LEGACY_SETTINGS_KEY)).toBeNull()
        expect(storage.getItem(STORAGE_KEYS.locale)).toBe('"ar"')
        // The 3D options move over (versioned); language/motion/extras went to their own keys.
        // Particles and drift become the nearest graphics preset (v3): many particles + drift is Best.
        expect(JSON.parse(storage.getItem(STORAGE_KEYS.settings3d)!)).toEqual({ v: 3, movement: 'free', graphics: 'best', theme: 'asgard' })
        expect(migrateLegacySettings(storage)).toEqual({})
    })

    it('removes every loregeek:* key and nothing else', () => {
        const storage = new MemoryStorage()
        storage.setItem('loregeek:progress', '{}')
        storage.setItem('loregeek:progress:u1', '{}')
        storage.setItem('loregeek:locale', '"nl"')
        storage.setItem('sb-supabase-auth-token', 'x')
        storage.setItem('other-app', 'y')
        expect(clearAppStorage(storage).sort()).toEqual(['loregeek:locale', 'loregeek:progress', 'loregeek:progress:u1'])
        expect(storage.keys().sort()).toEqual(['other-app', 'sb-supabase-auth-token'])
    })
})

describe('settings store: language and reduced motion', () => {
    beforeEach(() => setActivePinia(createPinia()))

    it('defaults to English and follows the OS for motion', () => {
        const settings = useSettingsStore()
        settings.hydrate(new MemoryStorage())
        expect(settings.locale).toBe('en')
        expect(settings.reducedMotion).toBeNull()
        expect(settings.hiddenExtras).toBe(true)
    })

    it('persists an explicit choice', () => {
        const storage = new MemoryStorage()
        const settings = useSettingsStore()
        settings.hydrate(storage)
        settings.setLocale('ar')
        settings.setReducedMotion(false)
        settings.setHiddenExtras(false)
        setActivePinia(createPinia())
        const again = useSettingsStore()
        again.hydrate(storage)
        expect(again.locale).toBe('ar')
        expect(again.reducedMotion).toBe(false)
        expect(again.hiddenExtras).toBe(false)
    })

    it('ignores unknown stored locales', () => {
        const storage = new MemoryStorage()
        storage.setItem(STORAGE_KEYS.locale, '"xx"')
        const settings = useSettingsStore()
        settings.hydrate(storage)
        expect(settings.locale).toBe('en')
    })
})
