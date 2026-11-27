/**
 * The collectibles store (stores/collectibles.ts): the list comes from the
 * server, else from the cache on the device, else from the built-in MCU set;
 * what the app sees is the enabled items of the active franchise.
 */
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_COLLECTIBLES } from '#shared/catalog'
import type { Collectible } from '#shared/schemas'
import { COLLECTIBLES_CACHE_VERSION, readCachedCollectibles, useCollectiblesStore } from '~/stores/collectibles'
import { STORAGE_KEYS, type KeyValueStorage } from '~/utils/storage'

class MemoryStorage implements KeyValueStorage {
    data = new Map<string, string>()
    getItem(key: string) {
        return this.data.get(key) ?? null
    }

    setItem(key: string, value: string) {
        this.data.set(key, value)
    }

    removeItem(key: string) {
        this.data.delete(key)
    }
}

const base = DEFAULT_COLLECTIBLES[0]!
const shield: Collectible = {
    ...base,
    code: 'caps_shield',
    set: 'caps_shield',
    names: { en: 'Captain America\'s shield', nl: 'Het schild van Captain America' },
    model: { url: '/models/shield/shield.glb', node: 'Shield' },
    colour: '#C81E28',
    sort_order: 7,
}
const SERVER: Collectible[] = [...DEFAULT_COLLECTIBLES.slice(0, 2), shield]
const CACHED: Collectible[] = [DEFAULT_COLLECTIBLES[5]!]

const codes = (items: readonly Collectible[]) => items.map(item => item.code)

describe('collectibles store: where the list comes from', () => {
    let storage: MemoryStorage

    beforeEach(() => {
        storage = new MemoryStorage()
        setActivePinia(createPinia())
    })

    function cache(items: unknown, v: unknown = COLLECTIBLES_CACHE_VERSION) {
        storage.setItem(STORAGE_KEYS.collectibles, JSON.stringify({ v, items }))
    }

    it('starts with the built-in MCU set', () => {
        const store = useCollectiblesStore()
        expect(store.source).toBe('default')
        expect(codes(store.items)).toEqual(codes(DEFAULT_COLLECTIBLES))
    })

    it('the server list wins and is cached', async () => {
        cache(CACHED)
        const store = useCollectiblesStore()
        await store.load(async () => SERVER, storage)
        expect(store.source).toBe('server')
        expect(codes(store.items)).toEqual(['space_stone', 'mind_stone', 'caps_shield'])
        expect(codes(readCachedCollectibles(storage)!)).toEqual(['space_stone', 'mind_stone', 'caps_shield'])
    })

    it('the cache shows right away, before the server answers', async () => {
        cache(CACHED)
        const store = useCollectiblesStore()
        let answer: (items: unknown) => void = () => {}
        const loading = store.load(() => new Promise((resolve) => {
            answer = resolve
        }), storage)
        expect(store.source).toBe('cache')
        expect(codes(store.items)).toEqual(['soul_stone'])
        answer(SERVER)
        await loading
        expect(store.source).toBe('server')
    })

    it('offline or no API: the cached list stays', async () => {
        cache(CACHED)
        const store = useCollectiblesStore()
        await store.load(async () => {
            throw new Error('offline')
        }, storage)
        expect(store.source).toBe('cache')
        expect(codes(store.items)).toEqual(['soul_stone'])
        expect(codes(readCachedCollectibles(storage)!)).toEqual(['soul_stone'])
    })

    it('offline without a cache: the built-in set stays', async () => {
        const store = useCollectiblesStore()
        await store.load(async () => {
            throw new Error('offline')
        }, storage)
        expect(store.source).toBe('default')
        expect(codes(store.items)).toEqual(codes(DEFAULT_COLLECTIBLES))
        expect(storage.getItem(STORAGE_KEYS.collectibles)).toBeNull()
    })

    it('an answer that is not a valid list is ignored (an HTML page, a broken row)', async () => {
        cache(CACHED)
        const store = useCollectiblesStore()
        await store.load(async () => '<!doctype html><html></html>', storage)
        expect(store.source).toBe('cache')
        setActivePinia(createPinia())
        const other = useCollectiblesStore()
        await other.load(async () => [{ ...shield, colour: 'red' }], new MemoryStorage())
        expect(other.source).toBe('default')
        expect(codes(other.items)).toEqual(codes(DEFAULT_COLLECTIBLES))
    })

    it('a cache of another version or with a broken row is ignored', async () => {
        cache(CACHED, COLLECTIBLES_CACHE_VERSION + 1)
        expect(readCachedCollectibles(storage)).toBeNull()
        cache([{ ...shield, model: { url: 'https://example.com/x.glb', node: 'X' } }])
        expect(readCachedCollectibles(storage)).toBeNull()
        storage.setItem(STORAGE_KEYS.collectibles, 'not json')
        expect(readCachedCollectibles(storage)).toBeNull()
        expect(readCachedCollectibles(null)).toBeNull()
        const store = useCollectiblesStore()
        await store.load(async () => {
            throw new Error('offline')
        }, storage)
        expect(store.source).toBe('default')
    })

    it('an empty list from the server is the truth: nothing hides', async () => {
        cache(CACHED)
        const store = useCollectiblesStore()
        await store.load(async () => [], storage)
        expect(store.source).toBe('server')
        expect(store.items).toEqual([])
        expect(readCachedCollectibles(storage)).toEqual([])
    })

    it('loads once per session', async () => {
        const store = useCollectiblesStore()
        const fetchItems = vi.fn(async () => SERVER)
        await store.load(fetchItems, storage)
        await store.load(fetchItems, storage)
        expect(fetchItems).toHaveBeenCalledTimes(1)
    })
})

describe('collectibles store: what the app sees', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
    })

    it('only enabled items of the active franchise, in the admin\'s order', async () => {
        const store = useCollectiblesStore()
        await store.load(async () => [
            { ...shield, sort_order: 0 },
            { ...base, code: 'time_turner', franchise: 'wizarding', set: 'hallows' },
            { ...DEFAULT_COLLECTIBLES[1]!, enabled: false },
            DEFAULT_COLLECTIBLES[2]!,
            base,
        ])
        expect(codes(store.items)).toEqual(['caps_shield', 'space_stone', 'reality_stone'])
        expect(store.find('mind_stone')).toBeUndefined()
        expect(store.find('caps_shield')?.colour).toBe('#C81E28')
        store.setFranchise('wizarding')
        expect(codes(store.items)).toEqual(['time_turner'])
    })

    it('groups the items per set, sets in the order of their first item, and knows the Snap\'s set', async () => {
        const store = useCollectiblesStore()
        await store.load(async () => [{ ...shield, sort_order: 2 }, ...DEFAULT_COLLECTIBLES.slice(0, 1), ...DEFAULT_COLLECTIBLES.slice(2, 4)])
        expect(store.sets.map(entry => [entry.set, codes(entry.items)])).toEqual([
            ['infinity_stones', ['space_stone', 'reality_stone', 'power_stone']],
            ['caps_shield', ['caps_shield']],
        ])
        expect(codes(store.snapItems)).toEqual(['space_stone', 'reality_stone', 'power_stone'])
    })

    it('names an item in the interface language: its own name, else the locale files\', else English', () => {
        const store = useCollectiblesStore()
        expect(store.name(shield)).toBe('Captain America\'s shield')
        store.setLocale('nl')
        expect(store.name(shield)).toBe('Het schild van Captain America')
        store.setLocale('es')
        expect(store.name(shield)).toBe('Captain America\'s shield')
        store.setLocaleNames(code => (code === 'space_stone' ? 'Gema del Espacio' : null))
        expect(store.name(base)).toBe('Gema del Espacio')
        expect(store.name(shield)).toBe('Captain America\'s shield')
        // The admin's own name for the language wins over the locale files.
        expect(store.name({ ...base, names: { en: 'Space Stone', es: 'Gema Espacial' } })).toBe('Gema Espacial')
    })
})
