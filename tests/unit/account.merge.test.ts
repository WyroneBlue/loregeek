import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useProfileStore, type ProfilePatch, type ProfileRemote, type ProfileRow } from '~/stores/profile'
import { useProgressStore, type ProgressRemote, type RemoteProgressRow } from '~/stores/progress'
import { useSettingsStore } from '~/stores/settings'
import { connectAccount, disconnectAccount, requestGuestMerge, takeGuestMergeRequest } from '~/utils/accountSession'
import { STORAGE_KEYS, type KeyValueStorage } from '~/utils/storage'

/**
 * Phase 4: the one sign-in path (utils/accountSession.ts connectAccount).
 * After an explicit login/sign-up, guest progress and the guest's mode and
 * spoiler choice move into the account; a restored session keeps the account.
 */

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

const USER = '00000000-0000-0000-0000-000000000001'

class FakeProgressRemote implements ProgressRemote {
    userId = USER
    rows: RemoteProgressRow[] = []
    saved: Array<{ slug: string, status: string }> = []
    async fetchAll() {
        return this.rows
    }

    async save(slug: string, status: string) {
        this.saved.push({ slug, status })
    }
}

class FakeProfileRemote implements ProfileRemote {
    row: ProfileRow | null = {
        id: USER,
        experience_mode: 'extreme',
        spoiler_mode: 'smart',
        here_title_id: null,
        username: null,
        display_name: null,
    }

    patches: ProfilePatch[] = []
    taken = new Set(['sam_kijkt'])
    async fetch() {
        return this.row
    }

    async update(patch: ProfilePatch) {
        if (patch.username && this.taken.has(patch.username)) throw Object.assign(new Error('duplicate key'), { code: '23505' })
        this.patches.push(patch)
        if (this.row) this.row = { ...this.row, ...patch }
    }

    async isUsernameAvailable(username: string) {
        return !this.taken.has(username)
    }
}

let storage: MemoryStorage

function stores() {
    setActivePinia(createPinia())
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const profile = useProfileStore()
    settings.hydrate(storage)
    progress.hydrate(storage)
    return { settings, progress, profile }
}

beforeEach(() => {
    storage = new MemoryStorage()
})

describe('guest -> account merge (connectAccount)', () => {
    it('after login: guest progress, mode and spoiler choice move into the account', async () => {
        const s = stores()
        // Onboarding as a guest: Kernfilms, three titles, spoilers shown.
        s.settings.setMode('simple')
        s.settings.setSpoilerFilter(false)
        for (const slug of ['iron-man', 'iron-man-2', 'the-avengers']) s.progress.setStatus(slug, 'watched')
        s.progress.setStatus('thor', 'queued')

        const progressRemote = new FakeProgressRemote()
        progressRemote.rows = [{ slug: 'thor', status: 'watched', updatedAt: '2026-11-01T00:00:00Z' }]
        const profileRemote = new FakeProfileRemote()

        requestGuestMerge(storage)
        const result = await connectAccount(s, { profile: profileRemote, progress: progressRemote }, { mergeGuest: takeGuestMergeRequest(storage) })

        expect(result.mergedTitles).toBe(3)
        expect(result.mergedMode).toBe(true)
        expect(result.mergedSpoilerFilter).toBe(true)
        // Mode and spoiler filter: the guest's choice wins and is written to the profile.
        expect(s.settings.mode).toBe('simple')
        expect(s.settings.spoilerFilter).toBe(false)
        expect(profileRemote.patches).toEqual(expect.arrayContaining([{ experience_mode: 'simple' }, { spoiler_mode: 'reveal_all' }]))
        expect(s.profile.profile?.experienceMode).toBe('simple')
        // Progress: watched wins (Thor stays watched), new ticks are sent.
        expect(s.progress.statusOf('thor')).toBe('watched')
        expect(s.progress.statusOf('the-avengers')).toBe('watched')
        expect(progressRemote.saved.map(save => save.slug).sort()).toEqual(['iron-man', 'iron-man-2', 'the-avengers'])
        // The guest copy is gone and the request is used up.
        expect(storage.getItem(STORAGE_KEYS.progress)).toBeNull()
        expect(storage.getItem(STORAGE_KEYS.mergeGuest)).toBeNull()
        expect(takeGuestMergeRequest(storage)).toBe(false)
    })

    it('a restored session (no login request) keeps the account mode and does not merge', async () => {
        const s = stores()
        s.settings.setMode('simple')
        s.progress.setStatus('iron-man', 'watched')
        const progressRemote = new FakeProgressRemote()
        const profileRemote = new FakeProfileRemote()

        const result = await connectAccount(s, { profile: profileRemote, progress: progressRemote }, { mergeGuest: takeGuestMergeRequest(storage) })

        expect(result.mergedTitles).toBe(0)
        expect(result.mergedMode).toBe(false)
        expect(s.settings.mode).toBe('extreme')
        expect(profileRemote.patches).toEqual([])
        expect(progressRemote.saved).toEqual([])
        expect(s.progress.statusOf('iron-man')).toBe('open')
        expect(storage.getItem(STORAGE_KEYS.progress)).not.toBeNull()
    })

    it('a guest who never picked a mode does not overwrite the account mode', async () => {
        const s = stores()
        expect(s.settings.modeExplicit).toBe(false)
        const profileRemote = new FakeProfileRemote()
        await connectAccount(s, { profile: profileRemote, progress: new FakeProgressRemote() }, { mergeGuest: true })
        expect(s.settings.mode).toBe('extreme')
        expect(profileRemote.patches).toEqual([])
    })

    it('profile status goes to loading synchronously and settles to ready', async () => {
        const s = stores()
        const pending = connectAccount(s, { profile: new FakeProfileRemote(), progress: new FakeProgressRemote() }, { mergeGuest: false })
        expect(s.profile.status).toBe('loading')
        await pending
        expect(s.profile.status).toBe('ready')
        expect(s.profile.needsUsername).toBe(true)
    })

    it('saveIdentity stores the username; a taken name throws 23505', async () => {
        const s = stores()
        const profileRemote = new FakeProfileRemote()
        await connectAccount(s, { profile: profileRemote, progress: new FakeProgressRemote() }, { mergeGuest: false })
        expect(await s.profile.isUsernameAvailable('sam_kijkt')).toBe(false)
        await expect(s.profile.saveIdentity({ username: 'sam_kijkt', displayName: null })).rejects.toMatchObject({ code: '23505' })
        await s.profile.saveIdentity({ username: 'sam', displayName: 'Sam' })
        expect(s.profile.profile).toMatchObject({ username: 'sam', displayName: 'Sam' })
        expect(s.profile.needsUsername).toBe(false)
    })

    it('sign-out returns to the guest state', async () => {
        const s = stores()
        await connectAccount(s, { profile: new FakeProfileRemote(), progress: new FakeProgressRemote() }, { mergeGuest: false })
        disconnectAccount(s)
        expect(s.profile.status).toBe('idle')
        expect(s.profile.profile).toBeNull()
        expect(s.progress.isGuest).toBe(true)
    })
})
