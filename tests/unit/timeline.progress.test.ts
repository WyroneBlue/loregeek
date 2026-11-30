import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import type { WatchStatus } from '#shared/catalog'
import { useCatalogStore } from '~/stores/catalog'
import { useProgressStore, type ProgressRemote, type RemoteProgressRow } from '~/stores/progress'
import { GUEST_BAR_RETURN_TICKS, useSettingsStore } from '~/stores/settings'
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

let storage: MemoryStorage

function freshStores(target: KeyValueStorage = storage) {
    setActivePinia(createPinia())
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const catalog = useCatalogStore()
    settings.hydrate(target)
    progress.hydrate(target)
    return { settings, progress, catalog }
}

function slugsFor(mode: 'simple' | 'in_depth' | 'extreme') {
    return useCatalogStore().forMode(mode).map(title => title.slug)
}

beforeEach(() => {
    storage = new MemoryStorage()
})

describe('progress store (guest)', () => {
    it('ticks Thor: 3 -> 4, and undo restores 3', () => {
        const { progress } = freshStores()
        for (const slug of ['iron-man', 'the-incredible-hulk', 'iron-man-2']) progress.setStatus(slug, 'watched')
        const mode = slugsFor('in_depth')
        expect(progress.summary(mode)).toMatchObject({ watched: 3, total: 68 })

        const change = progress.toggleWatched('thor')
        expect(change).toEqual({ slug: 'thor', previous: 'open', next: 'watched' })
        expect(progress.summary(mode).watched).toBe(4)

        progress.setStatus(change.slug, change.previous)
        expect(progress.statusOf('thor')).toBe('open')
        expect(progress.summary(mode).watched).toBe(3)
    })

    it('tap on a watched circle un-watches; queued and skipped become watched', () => {
        const { progress } = freshStores()
        progress.setStatus('thor', 'watched')
        expect(progress.toggleWatched('thor').next).toBe('open')
        progress.setStatus('loki', 'queued')
        expect(progress.toggleWatched('loki')).toEqual({ slug: 'loki', previous: 'queued', next: 'watched' })
        progress.setStatus('iron-man-3', 'skipped')
        expect(progress.toggleWatched('iron-man-3').next).toBe('watched')
    })

    it('skipped titles leave the denominator ("2 van 67")', () => {
        const { progress } = freshStores()
        progress.setStatus('iron-man', 'watched')
        progress.setStatus('iron-man-2', 'watched')
        progress.setStatus('the-incredible-hulk', 'skipped')
        expect(progress.summary(slugsFor('in_depth'))).toMatchObject({ watched: 2, skipped: 1, total: 67 })
    })

    it('mode switch changes the counts: 40 / 68 / 93', () => {
        const { progress, settings, catalog } = freshStores()
        const totals = (['simple', 'in_depth', 'extreme'] as const).map((mode) => {
            settings.setMode(mode)
            return progress.summary(catalog.forMode(settings.mode).map(t => t.slug)).total
        })
        expect(totals).toEqual([40, 68, 93])
        expect(storage.getItem(STORAGE_KEYS.mode)).toBe('"extreme"')
    })

    it('remaining hours are always a lower bound with "±"', () => {
        const { progress, catalog } = freshStores()
        const all = catalog.forMode('extreme')
        const before = progress.remainingRuntime(all)
        expect(before.label).toBe('± 437')
        expect(before.isLowerBound).toBe(true)
        progress.setStatus('iron-man', 'watched')
        const after = progress.remainingRuntime(all)
        expect(after.label.startsWith('± ')).toBe(true)
        expect(after.hours).toBe(Math.round((before.hours * 60 - 126) / 60))
    })

    it('persists under loregeek:progress and reads it back on the next visit', () => {
        const first = freshStores()
        first.progress.setStatus('thor', 'watched')
        first.progress.setStatus('loki', 'queued')
        expect(storage.getItem(STORAGE_KEYS.progress)).toContain('"thor"')

        const second = freshStores()
        expect(second.progress.statusOf('thor')).toBe('watched')
        expect(second.progress.statusOf('loki')).toBe('queued')
        expect(second.progress.ticks).toBe(1)
    })

    it('guest bar: hidden after dismiss, back after 5 more ticks', () => {
        const { progress, settings } = freshStores()
        expect(settings.isGuestBarVisible(progress.ticks)).toBe(true)
        settings.dismissGuestBar(progress.ticks)
        const slugs = slugsFor('in_depth')
        for (let i = 0; i < GUEST_BAR_RETURN_TICKS - 1; i++) progress.setStatus(slugs[i]!, 'watched')
        expect(settings.isGuestBarVisible(progress.ticks)).toBe(false)
        progress.setStatus(slugs[GUEST_BAR_RETURN_TICKS]!, 'watched')
        expect(settings.isGuestBarVisible(progress.ticks)).toBe(true)
    })
})

class FakeRemote implements ProgressRemote {
    userId = 'user-1'
    rows: RemoteProgressRow[] = []
    saved: Array<{ slug: string, status: string }> = []
    failSaves = false

    async fetchAll() {
        return this.rows
    }

    async save(slug: string, status: string) {
        if (this.failSaves) throw new Error('offline')
        this.saved.push({ slug, status })
    }
}

function row(slug: string, status: WatchStatus, updatedAt = '2026-01-01T00:00:00.000Z'): RemoteProgressRow {
    return { slug, status, updatedAt }
}

describe('progress store (signed in)', () => {
    it('loads the account rows and sends changes by slug (title_id is the remote\'s job)', async () => {
        const { progress } = freshStores()
        const remote = new FakeRemote()
        remote.rows = [row('iron-man', 'watched'), row('thor', 'queued')]
        await progress.attachAccount(remote)
        expect(progress.isGuest).toBe(false)
        expect(progress.statusOf('iron-man')).toBe('watched')

        progress.setStatus('thor', 'watched')
        await Promise.resolve()
        expect(remote.saved).toEqual([{ slug: 'thor', status: 'watched' }])
    })

    it('keeps unsynced changes while offline and flushes them later', async () => {
        const { progress } = freshStores()
        const remote = new FakeRemote()
        await progress.attachAccount(remote)
        remote.failSaves = true
        progress.setStatus('thor', 'watched')
        await Promise.resolve()
        expect(Object.keys(progress.pending)).toEqual(['thor'])

        remote.failSaves = false
        await progress.flushPending()
        expect(remote.saved).toEqual([{ slug: 'thor', status: 'watched' }])
        expect(progress.pending).toEqual({})
    })

    it('on sync a pending local change wins over the server copy (latest user intent)', async () => {
        const { progress } = freshStores()
        const remote = new FakeRemote()
        await progress.attachAccount(remote)
        remote.failSaves = true
        progress.setStatus('thor', 'skipped')
        remote.rows = [row('thor', 'watched', '2030-01-01T00:00:00.000Z')]
        remote.failSaves = false
        await progress.sync()
        expect(progress.statusOf('thor')).toBe('skipped')
        expect(remote.saved).toEqual([{ slug: 'thor', status: 'skipped' }])
    })

    it('remote watched + pending open: open after sync and a delete is sent', async () => {
        const { progress } = freshStores()
        const remote = new FakeRemote()
        remote.rows = [row('thor', 'watched')]
        await progress.attachAccount(remote)
        expect(progress.statusOf('thor')).toBe('watched')

        remote.failSaves = true
        progress.setStatus('thor', 'open')
        await Promise.resolve()
        expect(progress.pending.thor?.status).toBe('open')

        remote.failSaves = false
        await progress.sync()
        expect(progress.statusOf('thor')).toBe('open')
        expect(remote.saved).toEqual([{ slug: 'thor', status: 'open' }])
        expect(progress.pending).toEqual({})
    })

    it('rows without a pending change follow the server copy', async () => {
        const { progress } = freshStores()
        const remote = new FakeRemote()
        remote.rows = [row('thor', 'watched')]
        await progress.attachAccount(remote)
        remote.rows = [row('thor', 'queued', '2030-01-01T00:00:00.000Z')]
        await progress.sync()
        expect(progress.statusOf('thor')).toBe('queued')
        expect(remote.saved).toEqual([])
    })

    it('mergeGuestIntoAccount moves guest progress into the account in one call (phase 4)', async () => {
        const { progress } = freshStores()
        progress.setStatus('iron-man', 'watched')
        progress.setStatus('thor', 'queued')
        const remote = new FakeRemote()
        remote.rows = [row('thor', 'watched')]
        await progress.attachAccount(remote)
        const changed = await progress.mergeGuestIntoAccount()
        expect(changed).toBe(1)
        expect(progress.statusOf('iron-man')).toBe('watched')
        expect(progress.statusOf('thor')).toBe('watched')
        expect(remote.saved).toEqual([{ slug: 'iron-man', status: 'watched' }])
        expect(storage.getItem(STORAGE_KEYS.progress)).toBeNull()
    })

    it('sign-out returns to the guest copy on this device', async () => {
        const { progress } = freshStores()
        progress.setStatus('iron-man', 'watched')
        const remote = new FakeRemote()
        remote.rows = [row('thor', 'watched')]
        await progress.attachAccount(remote)
        expect(progress.statusOf('iron-man')).toBe('open')
        progress.detachAccount()
        expect(progress.statusOf('iron-man')).toBe('watched')
        expect(progress.statusOf('thor')).toBe('open')
    })
})
