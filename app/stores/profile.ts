/**
 * The signed-in user's profile fields the app needs now: experience mode,
 * spoiler filter, the "Hier ben je" anchor (profiles.here_title_id) and the
 * identity chosen after sign-up (username, display_name).
 * Supabase access goes through an attached remote, so the store itself stays
 * free of Nuxt composables (unit-testable).
 */
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { ExperienceMode } from '#shared/catalog'
import { isExperienceMode } from '~/utils/storage'
import { useCatalogStore } from './catalog'

export interface ProfileSnapshot {
    id: string
    experienceMode: ExperienceMode
    spoilerFilter: boolean
    hereTitleId: number | null
    username: string | null
    displayName: string | null
}

export interface ProfileRow {
    id: string
    experience_mode: string
    spoiler_mode: string
    here_title_id: number | null
    username: string | null
    display_name: string | null
}

export type ProfilePatch = Partial<Pick<ProfileRow, 'experience_mode' | 'spoiler_mode' | 'here_title_id' | 'username' | 'display_name'>>

export interface ProfileRemote {
    /** The own row (created with only `id` when missing); null when it cannot be read. */
    fetch(): Promise<ProfileRow | null>
    /** Throws the Supabase/Postgres error (e.g. code 23505 for a taken username). */
    update(patch: ProfilePatch): Promise<void>
    /** fn_username_available (signed-in only). */
    isUsernameAvailable(username: string): Promise<boolean>
}

/** idle = no account; loading; ready = row read (it may be null); error = could not read. */
export type ProfileStatus = 'idle' | 'loading' | 'ready' | 'error'

export function profileFromRow(row: ProfileRow): ProfileSnapshot {
    return {
        id: row.id,
        experienceMode: isExperienceMode(row.experience_mode) ? row.experience_mode : 'in_depth',
        spoilerFilter: row.spoiler_mode !== 'reveal_all',
        hereTitleId: row.here_title_id,
        username: row.username ?? null,
        displayName: row.display_name ?? null,
    }
}

/** How long route middleware waits for the profile before letting navigation through. */
export const PROFILE_WAIT_MS = 5000

export const useProfileStore = defineStore('profile', () => {
    const profile = ref<ProfileSnapshot | null>(null)
    const status = ref<ProfileStatus>('idle')
    let remote: ProfileRemote | null = null
    let loadToken = 0

    /** Slug of profiles.here_title_id, when set and known to the catalogue. */
    const hereSlug = computed(() => {
        const id = profile.value?.hereTitleId
        if (id == null) return null
        return useCatalogStore().slugById.get(id) ?? null
    })

    /** Signed in and the row is known to have no username yet (choose-username). */
    const needsUsername = computed(() => status.value === 'ready' && !profile.value?.username)

    /** Starts synchronously (status is 'loading' before the first await). */
    async function load(next: ProfileRemote): Promise<ProfileSnapshot | null> {
        remote = next
        const token = ++loadToken
        status.value = 'loading'
        try {
            const row = await next.fetch()
            if (token !== loadToken) return profile.value
            profile.value = row ? profileFromRow(row) : null
            status.value = 'ready'
        }
        catch {
            if (token !== loadToken) return profile.value
            profile.value = null
            status.value = 'error'
        }
        return profile.value
    }

    /**
     * Resolves once a pending or upcoming load has settled ('ready' or
     * 'error'), or after `timeoutMs`. Used by route middleware right after
     * sign-in, when the load may not have started yet.
     */
    function whenSettled(timeoutMs = PROFILE_WAIT_MS): Promise<ProfileStatus> {
        if (status.value === 'ready' || status.value === 'error') return Promise.resolve(status.value)
        return new Promise((resolve) => {
            const timer = setTimeout(() => {
                stop()
                resolve(status.value)
            }, timeoutMs)
            const stop = watch(status, (value) => {
                if (value !== 'ready' && value !== 'error') return
                clearTimeout(timer)
                stop()
                resolve(value)
            })
        })
    }

    function clear(): void {
        loadToken++
        remote = null
        profile.value = null
        status.value = 'idle'
    }

    async function saveExperienceMode(mode: ExperienceMode): Promise<void> {
        if (!remote || !profile.value) return
        profile.value = { ...profile.value, experienceMode: mode }
        await remote.update({ experience_mode: mode })
    }

    async function saveSpoilerFilter(on: boolean): Promise<void> {
        if (!remote || !profile.value) return
        profile.value = { ...profile.value, spoilerFilter: on }
        await remote.update({ spoiler_mode: on ? 'smart' : 'reveal_all' })
    }

    /** Jump-in (phase 6) sets the anchor; null clears it. */
    async function saveHereSlug(slug: string | null): Promise<void> {
        if (!remote || !profile.value) return
        const id = slug ? useCatalogStore().idBySlug.get(slug) ?? null : null
        profile.value = { ...profile.value, hereTitleId: id }
        await remote.update({ here_title_id: id })
    }

    /** choose-username: both values already normalized. Throws the remote error (23505 = taken). */
    async function saveIdentity(identity: { username: string, displayName: string | null }): Promise<void> {
        if (!remote) throw new Error('Not signed in')
        await remote.update({ username: identity.username, display_name: identity.displayName })
        if (profile.value) {
            profile.value = { ...profile.value, username: identity.username, displayName: identity.displayName }
            status.value = 'ready'
        }
        else {
            await load(remote)
        }
    }

    async function isUsernameAvailable(username: string): Promise<boolean> {
        if (!remote) throw new Error('Not signed in')
        return remote.isUsernameAvailable(username)
    }

    return {
        profile,
        status,
        hereSlug,
        needsUsername,
        load,
        whenSettled,
        clear,
        saveExperienceMode,
        saveSpoilerFilter,
        saveHereSlug,
        saveIdentity,
        isUsernameAvailable,
    }
})
