/**
 * "Spoilers op je telefoon" (Android, SpoilerGuard). Device state, never
 * synced to the account: SpoilerGuard lives on this phone.
 *
 * - prefs: "Nieuwe releases blokkeren", "Stoppen als ik iets als gezien
 *   markeer", titles blocked from their title page (with the keywords the
 *   user switched off) and auto titles the user unblocked.
 * - synced: what SpoilerGuard last accepted, so only differences are sent
 *   (utils/spoilerGuardSync.ts, runtime in plugins/native/bridges.ts).
 * - status: the last SpoilerGuardPlugin.getStatus() answer.
 * - downloadUrl: app_config.spoilerguard_download_url (null = not public yet).
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { nativePlatform, type NativePlatform } from '~/plugins/native/platform'
import { NOT_INSTALLED, SpoilerGuard, type SpoilerGuardStatus } from '~/plugins/native/spoilerGuard'
import { canSync, normalizeDownloadUrl, phoneProtectionState } from '~/utils/phoneProtection'
import {
    DEFAULT_PHONE_PROTECTION,
    forgetSyncedState,
    parsePhoneProtection,
    parseSynced,
    type PhoneProtectionPrefs,
    type SyncedTitles,
} from '~/utils/spoilerGuardSync'
import { getStorage, readJson, removeKey, STORAGE_KEYS, writeJson, type KeyValueStorage } from '~/utils/storage'

export const usePhoneProtectionStore = defineStore('phoneProtection', () => {
    const prefs = ref<PhoneProtectionPrefs>({ ...DEFAULT_PHONE_PROTECTION })
    const synced = ref<SyncedTitles>({})
    const status = ref<SpoilerGuardStatus | null>(null)
    const platform = ref<NativePlatform>('web')
    const downloadUrl = ref<string | null>(null)
    const downloadUrlLoaded = ref(false)
    const hydrated = ref(false)
    /** Bumped on every prefs change; the sync runtime watches it. */
    const revision = ref(0)

    let storage: KeyValueStorage | null = null

    const state = computed(() => phoneProtectionState(platform.value, status.value))
    const visible = computed(() => platform.value === 'android')
    const syncable = computed(() => canSync(state.value))

    function hydrate(target: KeyValueStorage | null = getStorage()): void {
        storage = target
        platform.value = nativePlatform()
        prefs.value = parsePhoneProtection(readJson<unknown>(storage, STORAGE_KEYS.phoneProtection, null))
        synced.value = parseSynced(readJson<unknown>(storage, STORAGE_KEYS.spoilerGuardSynced, null))
        hydrated.value = true
    }

    function ensureHydrated(): void {
        if (!hydrated.value) hydrate()
    }

    function savePrefs(next: PhoneProtectionPrefs): void {
        prefs.value = next
        revision.value++
        writeJson(storage, STORAGE_KEYS.phoneProtection, next)
    }

    function setSynced(next: SyncedTitles): void {
        synced.value = next
        writeJson(storage, STORAGE_KEYS.spoilerGuardSynced, next)
    }

    /**
     * Sign-out: drop the account's part of the synced record (watched states).
     * An empty record removes `loregeek:spoilerguard-synced` altogether; with
     * titles in SpoilerGuard only their slugs stay, so the next sync can still
     * remove them (utils/spoilerGuardSync.ts forgetSyncedState).
     */
    function forgetAccountSync(): void {
        ensureHydrated()
        const next = forgetSyncedState(synced.value)
        if (Object.keys(next).length === 0) {
            synced.value = {}
            removeKey(storage, STORAGE_KEYS.spoilerGuardSynced)
            return
        }
        setSynced(next)
    }

    /** Asks the plugin; never throws (a failing bridge counts as "not installed"). */
    async function refreshStatus(): Promise<SpoilerGuardStatus | null> {
        ensureHydrated()
        if (platform.value !== 'android') return null
        try {
            status.value = { ...NOT_INSTALLED, ...(await SpoilerGuard.getStatus()) }
        }
        catch {
            status.value = { ...NOT_INSTALLED }
        }
        return status.value
    }

    /** Loads the download URL once per session; an error or empty value means "not public yet". */
    async function loadDownloadUrl(fetchValue: () => Promise<unknown>): Promise<void> {
        if (downloadUrlLoaded.value) return
        try {
            downloadUrl.value = normalizeDownloadUrl(await fetchValue())
            downloadUrlLoaded.value = true
        }
        catch {
            downloadUrl.value = null
        }
    }

    function setAutoReleases(on: boolean): void {
        ensureHydrated()
        savePrefs({ ...prefs.value, autoReleases: on, excluded: on ? prefs.value.excluded : [] })
    }

    function setStopOnWatched(on: boolean): void {
        ensureHydrated()
        savePrefs({ ...prefs.value, stopOnWatched: on })
    }

    function isBlocked(slug: string, auto: boolean): boolean {
        if (prefs.value.blocked[slug]) return true
        return auto && prefs.value.autoReleases && !prefs.value.excluded.includes(slug)
    }

    /** "Spoilers blokkeren" in the sheet. */
    function block(slug: string, disabledKeywords: string[], now: Date = new Date()): void {
        ensureHydrated()
        const blocked = { ...prefs.value.blocked, [slug]: { at: prefs.value.blocked[slug]?.at ?? now.toISOString(), disabledKeywords } }
        savePrefs({ ...prefs.value, blocked, excluded: prefs.value.excluded.filter(entry => entry !== slug) })
    }

    /** "Niet meer blokkeren": also keeps auto-blocking away from this title. */
    function unblock(slug: string): void {
        ensureHydrated()
        const { [slug]: _removed, ...blocked } = prefs.value.blocked
        const excluded = prefs.value.excluded.includes(slug) ? prefs.value.excluded : [...prefs.value.excluded, slug]
        savePrefs({ ...prefs.value, blocked, excluded })
    }

    /** Chip tap in the sheet for a blocked title: saved right away. */
    function setDisabledKeywords(slug: string, disabledKeywords: string[]): void {
        ensureHydrated()
        const current = prefs.value.blocked[slug]
        const blocked = { ...prefs.value.blocked, [slug]: { at: current?.at ?? new Date().toISOString(), disabledKeywords } }
        savePrefs({ ...prefs.value, blocked })
    }

    return {
        prefs,
        synced,
        status,
        platform,
        downloadUrl,
        downloadUrlLoaded,
        hydrated,
        revision,
        state,
        visible,
        syncable,
        hydrate,
        ensureHydrated,
        setSynced,
        forgetAccountSync,
        refreshStatus,
        loadDownloadUrl,
        setAutoReleases,
        setStopOnWatched,
        isBlocked,
        block,
        unblock,
        setDisabledKeywords,
    }
})
