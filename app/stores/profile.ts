/**
 * The signed-in user's profile fields the app needs now: experience mode,
 * spoiler filter, the "Hier ben je" anchor (profiles.here_title_id), the
 * identity chosen after sign-up (username, display_name), the avatar poster
 * path, the two privacy flags, XP and the account start date.
 * Supabase access goes through an attached remote, so the store itself stays
 * free of Nuxt composables (unit-testable).
 */
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { ExperienceMode } from '#shared/catalog'
import { isAvatarPath } from '#shared/account'
import { isExperienceMode } from '~/utils/storage'
import { useCatalogStore } from './catalog'

export interface ProfileSnapshot {
    id: string
    experienceMode: ExperienceMode
    spoilerFilter: boolean
    hereTitleId: number | null
    username: string | null
    displayName: string | null
    /** TMDB poster path ("/abc.jpg"), see shared/account.ts. */
    avatarPath: string | null
    showInGlobalRanking: boolean
    shareProgressWithFriends: boolean
    /** profiles.xp_total, kept by DB triggers (never written by the client). */
    xpTotal: number
    createdAt: string | null
}

export interface ProfileRow {
    id: string
    experience_mode: string
    spoiler_mode: string
    here_title_id: number | null
    username: string | null
    display_name: string | null
    avatar_url?: string | null
    show_in_global_ranking?: boolean
    share_progress_with_friends?: boolean
    xp_total?: number | null
    created_at?: string | null
}

/** Only columns the `authenticated` role may update (column grants in the phase 1 migration). */
export type ProfilePatch = Partial<Pick<ProfileRow,
    'experience_mode' | 'spoiler_mode' | 'here_title_id' | 'username' | 'display_name'
    | 'avatar_url' | 'show_in_global_ranking' | 'share_progress_with_friends'>>

export interface ProfileEdit {
    username: string
    displayName: string | null
    avatarPath: string | null
}

export interface PrivacySettings {
    showInGlobalRanking: boolean
    shareProgressWithFriends: boolean
}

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
        avatarPath: isAvatarPath(row.avatar_url) ? row.avatar_url : null,
        // Column defaults: hidden from the global ranking, visible to friends.
        showInGlobalRanking: row.show_in_global_ranking === true,
        shareProgressWithFriends: row.share_progress_with_friends !== false,
        xpTotal: typeof row.xp_total === 'number' && row.xp_total > 0 ? row.xp_total : 0,
        createdAt: row.created_at ?? null,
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

    /**
     * Jump-in (utils/jumpIn.ts) sets the anchor; null clears it. Throws when
     * the slug has no database id yet (the slug <-> id map is not loaded), so
     * an unknown slug never clears the anchor by accident.
     */
    async function saveHereSlug(slug: string | null): Promise<void> {
        // Throws (instead of skipping) without a remote, so a queued anchor
        // write (stores/progress.ts setHere) stays pending until it really lands.
        if (!remote) throw new Error('Not signed in')
        const id = slug ? useCatalogStore().idBySlug.get(slug) ?? null : null
        if (slug && id === null) throw new Error(`Unknown title: ${slug}`)
        await remote.update({ here_title_id: id })
        if (profile.value) profile.value = { ...profile.value, hereTitleId: id }
    }

    /**
     * Refetches the row for profiles.xp_total (kept by DB triggers) after
     * progress was flushed. Returns the previous and new XP, or null when it
     * could not be read (offline); the level-up toast compares the two.
     */
    async function refreshXp(): Promise<{ previous: number, next: number } | null> {
        if (!remote || !profile.value) return null
        const current = remote
        try {
            const row = await current.fetch()
            if (!row || current !== remote || !profile.value) return null
            const previous = profile.value.xpTotal
            const next = profileFromRow(row).xpTotal
            profile.value = { ...profile.value, xpTotal: next }
            return { previous, next }
        }
        catch {
            return null
        }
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

    /** Profile edit (Q1PAu): values already normalized and validated. Throws the remote error (23505 = taken). */
    async function saveProfile(edit: ProfileEdit): Promise<void> {
        if (!remote || !profile.value) throw new Error('Not signed in')
        if (edit.avatarPath !== null && !isAvatarPath(edit.avatarPath)) throw new Error('Invalid avatar path')
        await remote.update({ username: edit.username, display_name: edit.displayName, avatar_url: edit.avatarPath })
        profile.value = { ...profile.value, username: edit.username, displayName: edit.displayName, avatarPath: edit.avatarPath }
    }

    /** Settings privacy toggles; optimistic, rolled back when the write fails. */
    async function savePrivacy(patch: Partial<PrivacySettings>): Promise<void> {
        if (!remote || !profile.value) throw new Error('Not signed in')
        const before = profile.value
        profile.value = { ...before, ...patch }
        const row: ProfilePatch = {}
        if (patch.showInGlobalRanking !== undefined) row.show_in_global_ranking = patch.showInGlobalRanking
        if (patch.shareProgressWithFriends !== undefined) row.share_progress_with_friends = patch.shareProgressWithFriends
        try {
            await remote.update(row)
        }
        catch (error) {
            if (profile.value) {
                profile.value = {
                    ...profile.value,
                    showInGlobalRanking: before.showInGlobalRanking,
                    shareProgressWithFriends: before.shareProgressWithFriends,
                }
            }
            throw error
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
        refreshXp,
        saveIdentity,
        saveProfile,
        savePrivacy,
        isUsernameAvailable,
    }
})
