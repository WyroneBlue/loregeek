/**
 * Hidden extras (phase 11): the collectibles (stores/collectibles.ts: the six
 * Infinity Stones for the MCU), The Watcher, Stan Lee and the Snap.
 * Local-first like progress:
 * - Guest: discoveries live in `loregeek:extras` on this device.
 * - Account: rows of easter_egg_discoveries (code, found_at, count), cached
 *   under `loregeek:extras:<userId>` with the codes that were not sent yet.
 *   A discovery is an upsert with the count incremented.
 * - Sign-in: the guest copy merges into the account (earliest date, counts
 *   add up) through connectAccount (utils/accountSession.ts).
 * Discoveries are client-reported on purpose (docs/build-plan.md, review
 * decision after phase 8). Badge awarding stays server-side.
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
    extrasCounts,
    legacyToDiscoveries,
    mergeGuestDiscoveries,
    mergeServerDiscoveries,
    recordDiscovery,
    sanitizeDiscoveries,
    shouldSnap,
    type Discovery,
    type DiscoveryMap,
    type ExtraCode,
} from '#shared/catalog'
import { SNAP_SET } from '#shared/catalog/collectibles'
import { useCollectiblesStore } from './collectibles'
import { getStorage, readJson, removeKey, STORAGE_KEYS, writeJson, type KeyValueStorage } from '~/utils/storage'

/** Supabase adapter; implemented in plugins/progress-sync.client.ts. */
export interface ExtrasRemote {
    userId: string
    fetchAll(): Promise<DiscoveryMap>
    /** Upserts easter_egg_discoveries (user_id, code) with found_at and count. */
    save(code: ExtraCode, discovery: Discovery): Promise<void>
}

interface StoredExtras {
    v: 1
    found: DiscoveryMap
    unsent?: ExtraCode[]
}

/** Reads the guest copy; the pre-rebuild `lorely:easter-eggs` state is converted once. */
export function readGuestDiscoveries(storage: KeyValueStorage | null, now: () => string = () => new Date().toISOString()): DiscoveryMap {
    const stored = readJson<Partial<StoredExtras>>(storage, STORAGE_KEYS.extras, {})
    let found = sanitizeDiscoveries(stored.found)
    const legacy = readJson<unknown>(storage, STORAGE_KEYS.legacyEasterEggs, null)
    if (legacy) {
        found = mergeGuestDiscoveries(legacyToDiscoveries(legacy, now()), found)
        writeJson(storage, STORAGE_KEYS.extras, { v: 1, found } satisfies StoredExtras)
        removeKey(storage, STORAGE_KEYS.legacyEasterEggs)
    }
    return found
}

export const useExtrasStore = defineStore('extras', () => {
    const found = ref<DiscoveryMap>({})
    const unsent = ref<ExtraCode[]>([])
    const owner = ref<string | null>(null)
    /** Goes up after every successful save to the account; the rewards sync watches it. */
    const savedRevision = ref(0)
    const hydrated = ref(false)

    let storage: KeyValueStorage | null = null
    let remote: ExtrasRemote | null = null
    let now: () => string = () => new Date().toISOString()

    /** Counts follow the collectibles that exist now (the admin's list). */
    const collectibles = useCollectiblesStore()
    const counts = computed(() => extrasCounts(found.value, collectibles.items))
    const codes = computed(() => Object.keys(found.value) as ExtraCode[])

    function has(code: ExtraCode): boolean {
        return Boolean(found.value[code])
    }

    function discovery(code: ExtraCode): Discovery | null {
        return found.value[code] ?? null
    }

    function persist(): void {
        if (owner.value) {
            writeJson(storage, STORAGE_KEYS.accountExtras(owner.value), { v: 1, found: found.value, unsent: unsent.value } satisfies StoredExtras)
        }
        else {
            writeJson(storage, STORAGE_KEYS.extras, { v: 1, found: found.value } satisfies StoredExtras)
        }
    }

    function hydrate(target: KeyValueStorage | null = getStorage(), clock?: () => string): void {
        storage = target
        if (clock) now = clock
        if (!owner.value) found.value = readGuestDiscoveries(storage, now)
        hydrated.value = true
    }

    async function send(code: ExtraCode): Promise<void> {
        const current = remote
        const value = found.value[code]
        if (!current || !value) return
        try {
            await current.save(code, value)
            if (remote !== current) return
            // Only clear when nothing newer was recorded meanwhile.
            if (found.value[code]?.count === value.count) unsent.value = unsent.value.filter(item => item !== code)
            persist()
            savedRevision.value++
        }
        catch {
            // Stays in `unsent`; sent on the next sign-in or discovery.
        }
    }

    /**
     * Records a discovery (count + 1 on a repeat). Resolves after the first
     * attempt to save it to the account. `first` tells the caller to show the
     * discovery moment; `snap` is true when this was the last item of the
     * Snap's set (SNAP_SET, the Infinity Stones).
     */
    async function record(code: ExtraCode): Promise<{ first: boolean, discovery: Discovery, snap: boolean }> {
        const result = recordDiscovery(found.value, code, now())
        found.value = result.map
        if (owner.value && !unsent.value.includes(code)) unsent.value = [...unsent.value, code]
        persist()
        const snap = collectibles.find(code)?.set === SNAP_SET && shouldSnap(result.map, collectibles.items)
        await send(code)
        return { first: result.first, discovery: result.map[code]!, snap }
    }

    /**
     * Switches to the account: cached copy first, then the server rows. With
     * mergeGuest the guest discoveries move in (and the guest copy is cleared).
     */
    async function attachAccount(next: ExtrasRemote, options: { mergeGuest?: boolean } = {}): Promise<void> {
        const guest = options.mergeGuest ? readGuestDiscoveries(storage, now) : {}
        remote = next
        owner.value = next.userId
        const cached = readJson<Partial<StoredExtras>>(storage, STORAGE_KEYS.accountExtras(next.userId), {})
        let local = sanitizeDiscoveries(cached.found)
        const pendingCodes = new Set<ExtraCode>((cached.unsent ?? []).filter((code): code is ExtraCode => code in local))
        found.value = local
        unsent.value = [...pendingCodes]

        try {
            const server = await next.fetchAll()
            if (remote !== next) return
            local = mergeServerDiscoveries(server, local, pendingCodes)
        }
        catch {
            if (remote !== next) return
        }

        if (Object.keys(guest).length > 0) {
            local = mergeGuestDiscoveries(local, guest)
            for (const code of Object.keys(guest) as ExtraCode[]) pendingCodes.add(code)
        }
        if (options.mergeGuest) removeKey(storage, STORAGE_KEYS.extras)
        found.value = local
        unsent.value = [...pendingCodes]
        persist()
        for (const code of [...pendingCodes]) await send(code)
    }

    /** Back to the guest copy after sign-out. */
    function detachAccount(): void {
        remote = null
        owner.value = null
        unsent.value = []
        found.value = readGuestDiscoveries(storage, now)
    }

    return {
        found,
        unsent,
        owner,
        savedRevision,
        hydrated,
        counts,
        codes,
        has,
        discovery,
        hydrate,
        record,
        attachAccount,
        detachAccount,
    }
})
