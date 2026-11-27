import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CONFIG_VALUE_SCHEMAS } from '#shared/schemas'
import { normalizeSpoilerGuardUrl, SPOILERGUARD_URL_KEY } from '~/utils/spoilerGuardLink'
import { removeRetiredKeys, STORAGE_KEYS, type KeyValueStorage } from '~/utils/storage'

/**
 * SpoilerGuard is a link to its website (user decision 2026-11-27): no
 * native plugin, no package visibility, no certificate pin, no data exchange.
 */

const ROOT = resolve(import.meta.dirname, '../..')
const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8')
const LOCALES = ['nl', 'en', 'es', 'pt', 'it', 'tr', 'ar', 'zh', 'ja']

describe('SpoilerGuard website URL (app_config.spoilerguard_url)', () => {
    it('empty, missing or not https means "Binnenkort beschikbaar"', () => {
        expect(SPOILERGUARD_URL_KEY).toBe('spoilerguard_url')
        for (const value of [undefined, null, '', '   ', 42, 'not a url', 'http://spoilerguard.example', 'javascript:alert(1)', 'ftp://spoilerguard.example']) {
            expect(normalizeSpoilerGuardUrl(value), String(value)).toBeNull()
        }
    })

    it('keeps an https link (trimmed)', () => {
        expect(normalizeSpoilerGuardUrl(' https://spoilerguard.example/ ')).toBe('https://spoilerguard.example/')
        expect(normalizeSpoilerGuardUrl('https://spoilerguard.example/get?from=loregeek')).toBe('https://spoilerguard.example/get?from=loregeek')
    })

    it('admin validation: empty or an https URL', () => {
        const schema = CONFIG_VALUE_SCHEMAS.spoilerguard_url!
        expect(schema.safeParse('').success).toBe(true)
        expect(schema.safeParse('https://spoilerguard.example').success).toBe(true)
        expect(schema.safeParse('http://spoilerguard.example').success).toBe(false)
        expect(CONFIG_VALUE_SCHEMAS.spoilerguard_download_url).toBeUndefined()
    })

    it('the migration seeds the renamed key', () => {
        const migration = read('supabase/migrations/20261127000000_loregeek_redesign.sql')
        expect(migration).toContain("values ('spoilerguard_url', '\"\"'::jsonb")
        expect(migration).not.toContain('spoilerguard_download_url')
    })
})

describe('no SpoilerGuard integration is left', () => {
    it('Android: no plugin, no <queries>, no certificate pin', () => {
        expect(existsSync(resolve(ROOT, 'android/app/src/main/java/com/loregeek/mcu/plugins/SpoilerGuardPlugin.java'))).toBe(false)
        expect(read('android/app/src/main/java/com/loregeek/mcu/MainActivity.java')).not.toContain('SpoilerGuard')
        const manifest = read('android/app/src/main/AndroidManifest.xml')
        expect(manifest).not.toContain('<queries>')
        expect(manifest).not.toContain('com.spoilerguard')
        expect(read('android/app/build.gradle')).not.toMatch(/spoilerGuardCertSha256|SPOILERGUARD_CERT_SHA256/)
    })

    it('web: no sync, store or status page', () => {
        for (const path of [
            'app/plugins/native/spoilerGuard.ts',
            'app/utils/spoilerGuardSync.ts',
            'app/utils/phoneProtection.ts',
            'app/stores/phoneProtection.ts',
            'app/composables/usePhoneProtection.ts',
            'app/pages/settings/phone-protection.vue',
            'app/components/title/PhoneProtectionSheet.vue',
            'app/components/title/PhoneProtectionRow.vue',
        ]) {
            expect(existsSync(resolve(ROOT, path)), path).toBe(false)
        }
        expect(read('app/plugins/native/bridges.ts')).not.toMatch(/SpoilerGuard\.|spoilerGuardSync/)
        expect(read('app/composables/useAuth.ts')).not.toContain('forgetAccountSync')
    })
})

describe('cleanup of the old sync keys on existing installs', () => {
    function memory(entries: Record<string, string>): KeyValueStorage & { map: Map<string, string> } {
        const map = new Map(Object.entries(entries))
        return {
            map,
            getItem: key => map.get(key) ?? null,
            setItem: (key, value) => void map.set(key, value),
            removeItem: key => void map.delete(key),
        }
    }

    it('removes loregeek:spoilerguard-synced and loregeek:phone-protection once, even after the legacy migration ran', () => {
        const storage = memory({
            [STORAGE_KEYS.migrated]: '1',
            'loregeek:spoilerguard-synced': '{"thor":{"hash":"x","watched":true}}',
            'loregeek:phone-protection': '{"autoReleases":true}',
            [STORAGE_KEYS.locale]: '"nl"',
        })
        expect(removeRetiredKeys(storage).sort()).toEqual(['loregeek:phone-protection', 'loregeek:spoilerguard-synced'])
        expect([...storage.map.keys()].sort()).toEqual([STORAGE_KEYS.locale, STORAGE_KEYS.migrated].sort())
        // Second start: nothing left to do.
        expect(removeRetiredKeys(storage)).toEqual([])
        expect(removeRetiredKeys(null)).toEqual([])
    })

    it('runs on every settings hydrate (not behind the loregeek:migrated flag)', () => {
        const store = read('app/stores/settings.ts')
        expect(store).toMatch(/migrateLegacySettings\(storage\)\s+removeRetiredKeys\(storage\)/)
    })
})

describe('copy', () => {
    it('nl matches the agreed text', () => {
        const nl = JSON.parse(read('i18n/locales/nl/phone.json')).spoilerGuard
        expect(nl.title).toBe('Spoilers buiten Loregeek')
        expect(nl.body).toBe('SpoilerGuard blokkeert spoilers in je hele browser of op je Android-telefoon. Kies op de website wat bij je past: browserextensie of Android-app.')
        expect(nl.open).toBe('Naar SpoilerGuard')
        expect(nl.soon).toBe('Binnenkort beschikbaar')
    })

    it('every locale has the block and no old phone-protection copy', () => {
        for (const locale of LOCALES) {
            const phone = JSON.parse(read(`i18n/locales/${locale}/phone.json`))
            expect(phone.phoneProtection, locale).toBeUndefined()
            for (const key of ['title', 'rowMeta', 'body', 'note', 'open', 'newWindow', 'soon', 'loading', 'onboarding']) {
                expect(phone.spoilerGuard[key], `${locale} ${key}`).toBeTruthy()
            }
        }
    })
})
