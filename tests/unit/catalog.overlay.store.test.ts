/**
 * Phase 14: the catalog store merges `titles` rows over the bundled titles.
 * The bundled data stays the fallback; the 40/61/68 counts stay pinned to the
 * bundled files in catalog.counts.test.ts, which never sees the overlay.
 */
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { mcuTitles } from '~/data/catalog'
import { useCatalogStore } from '~/stores/catalog'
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

const bundledThor = mcuTitles.find(title => title.slug === 'thor')!

beforeEach(() => {
    setActivePinia(createPinia())
})

describe('catalog store overlay', () => {
    it('shows an edited synopsis and runtime, keeps the 68 titles in order', async () => {
        const store = useCatalogStore()
        await store.loadOverlay(async () => [{ slug: 'thor', overview: 'Edited synopsis.', runtime_minutes: 99 }])
        expect(store.title('thor')?.overview).toBe('Edited synopsis.')
        expect(store.title('thor')?.runtime_minutes).toBe(99)
        expect(store.titles.map(title => title.slug)).toEqual(mcuTitles.map(title => title.slug))
        expect(store.titles).toHaveLength(68)
    })

    it('an invalid row and an unknown slug fall back to the bundled title', async () => {
        const store = useCatalogStore()
        await store.loadOverlay(async () => [{ slug: 'thor', type: 'documentary', overview: 'x' }, { slug: 'not-in-catalog', title: 'Nope' }])
        expect(store.title('thor')).toBe(bundledThor)
        expect(store.title('not-in-catalog')).toBeUndefined()
    })

    it('a failing fetch keeps the bundled data silently', async () => {
        const store = useCatalogStore()
        await expect(store.loadOverlay(async () => {
            throw new Error('offline')
        })).resolves.toBeUndefined()
        expect(store.title('thor')).toBe(bundledThor)
        expect(store.overlayApplied).toBe(false)
    })

    it('fetches at most once per session', async () => {
        const store = useCatalogStore()
        let calls = 0
        const fetchRows = async () => {
            calls++
            return []
        }
        await store.loadOverlay(fetchRows)
        await store.loadOverlay(fetchRows)
        expect(calls).toBe(1)
    })

    it('caches the last good overlay and applies it when the next fetch fails', async () => {
        const storage = new MemoryStorage()
        await useCatalogStore().loadOverlay(async () => [{ slug: 'thor', runtime_minutes: 77 }], storage)
        expect(storage.getItem(STORAGE_KEYS.catalogOverlay)).not.toBeNull()

        setActivePinia(createPinia())
        const offline = useCatalogStore()
        await offline.loadOverlay(async () => {
            throw new Error('offline')
        }, storage)
        expect(offline.title('thor')?.runtime_minutes).toBe(77)
    })

    it('a corrupt or invalid cache never breaks the catalog', async () => {
        const storage = new MemoryStorage()
        storage.setItem(STORAGE_KEYS.catalogOverlay, '{not json')
        const store = useCatalogStore()
        await store.loadOverlay(async () => {
            throw new Error('offline')
        }, storage)
        expect(store.title('thor')).toBe(bundledThor)

        setActivePinia(createPinia())
        storage.setItem(STORAGE_KEYS.catalogOverlay, JSON.stringify({ v: 1, rows: [{ slug: 'thor', release_date: 'someday' }] }))
        const other = useCatalogStore()
        await other.loadOverlay(async () => {
            throw new Error('offline')
        }, storage)
        expect(other.title('thor')).toBe(bundledThor)
    })

    it('the overlaid synopsis is still covered by the spoiler rules (field stays `overview`)', async () => {
        const store = useCatalogStore()
        await store.loadOverlay(async () => [{ slug: 'thor', overview: 'A new spoilery synopsis.' }])
        // The title page renders only title.overview inside UiSpoilerCover; the overlay adds no other synopsis field.
        const keysBefore = Object.keys(bundledThor).sort()
        const keysAfter = Object.keys(store.title('thor')!).sort()
        expect(keysAfter).toEqual(keysBefore)
    })
})
