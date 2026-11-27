/**
 * The collectibles hidden in the app (the six Infinity Stones for the MCU;
 * the admin panel manages them, shared/schemas/collectible.ts). Loaded once
 * per app session from GET /api/collectibles, validated, and cached on the
 * device. The order of trust: the server's list, else the last good list from
 * the cache, else the built-in MCU set (DEFAULT_COLLECTIBLES), so the hunt
 * works offline and before the first load.
 */
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { DEFAULT_COLLECTIBLES, SNAP_SET } from '#shared/catalog/collectibles'
import { collectiblesSchema, type Collectible } from '#shared/schemas/collectible'
import { DEFAULT_FRANCHISE } from '~/theme/franchises'
import { readJson, STORAGE_KEYS, writeJson, type KeyValueStorage } from '~/utils/storage'

export const COLLECTIBLES_CACHE_VERSION = 1

/** Where the list on screen came from. */
export type CollectiblesSource = 'default' | 'cache' | 'server'

export interface CollectibleSet {
    set: string
    items: Collectible[]
}

/** The stored list when it is a valid one of this cache version, else null. */
export function readCachedCollectibles(storage: KeyValueStorage | null): Collectible[] | null {
    const cached = readJson<{ v?: unknown, items?: unknown }>(storage, STORAGE_KEYS.collectibles, {})
    if (!cached || cached.v !== COLLECTIBLES_CACHE_VERSION) return null
    const parsed = collectiblesSchema.safeParse(cached.items)
    return parsed.success ? parsed.data : null
}

export const useCollectiblesStore = defineStore('collectibles', () => {
    const all = shallowRef<readonly Collectible[]>(DEFAULT_COLLECTIBLES)
    const source = ref<CollectiblesSource>('default')
    /** Active franchise and interface language; set by plugins/collectibles.client.ts. */
    const franchise = ref<string>(DEFAULT_FRANCHISE)
    const locale = ref('en')
    /** A translated name from the locale files for a built-in item, or null (set by the plugin). */
    let localeName: (code: string) => string | null = () => null
    let started = false

    /** The enabled items of the active franchise, in the admin's order. */
    const items = computed<Collectible[]>(() => all.value
        .filter(item => item.enabled && item.franchise === franchise.value)
        .sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code)))

    const byCode = computed(() => new Map(items.value.map(item => [item.code, item])))

    /** The items per set, sets in the order of their first item. */
    const sets = computed<CollectibleSet[]>(() => {
        const groups = new Map<string, Collectible[]>()
        for (const item of items.value) {
            const group = groups.get(item.set)
            if (group) group.push(item)
            else groups.set(item.set, [item])
        }
        return [...groups].map(([set, members]) => ({ set, items: members }))
    })

    /** The set whose completion is the Snap. */
    const snapItems = computed(() => items.value.filter(item => item.set === SNAP_SET))

    function find(code: string): Collectible | undefined {
        return byCode.value.get(code)
    }

    /**
     * The item's name in the interface language: the admin's name for that
     * language, else the locale files' name for a built-in item
     * (extras.stones.<code>.name), else its English name.
     */
    function name(item: Collectible): string {
        const own = (item.names as Partial<Record<string, string>>)[locale.value]
        return own ?? localeName(item.code) ?? item.names.en
    }

    /**
     * Once per session, without blocking: the cached list is applied right
     * away, then the server's list replaces it (and the cache). A failing
     * fetch or an answer that is not a valid list keeps what is there.
     */
    async function load(fetchItems: () => Promise<unknown>, storage: KeyValueStorage | null = null): Promise<void> {
        if (started) return
        started = true
        const cached = readCachedCollectibles(storage)
        if (cached) {
            all.value = cached
            source.value = 'cache'
        }
        try {
            const parsed = collectiblesSchema.safeParse(await fetchItems())
            if (!parsed.success) return
            all.value = parsed.data
            source.value = 'server'
            writeJson(storage, STORAGE_KEYS.collectibles, { v: COLLECTIBLES_CACHE_VERSION, items: parsed.data })
        }
        catch {
            // Offline or no backend: keep the cached (or built-in) list.
        }
    }

    function setFranchise(key: string): void {
        franchise.value = key
    }

    function setLocale(code: string): void {
        locale.value = code
    }

    function setLocaleNames(lookup: (code: string) => string | null): void {
        localeName = lookup
    }

    return { all, source, franchise, locale, items, byCode, sets, snapItems, find, name, load, setFranchise, setLocale, setLocaleNames }
})
