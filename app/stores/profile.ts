/**
 * The signed-in user's profile fields that the timeline needs: experience
 * mode, spoiler filter and the "Hier ben je" anchor (profiles.here_title_id).
 * Supabase access goes through an attached remote, so the store itself stays
 * free of Nuxt composables (unit-testable).
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { ExperienceMode } from '#shared/catalog'
import { isExperienceMode } from '~/utils/storage'
import { useCatalogStore } from './catalog'

export interface ProfileSnapshot {
    id: string
    experienceMode: ExperienceMode
    spoilerFilter: boolean
    hereTitleId: number | null
}

export interface ProfileRow {
    id: string
    experience_mode: string
    spoiler_mode: string
    here_title_id: number | null
}

export interface ProfileRemote {
    fetch(): Promise<ProfileRow | null>
    update(patch: Partial<Pick<ProfileRow, 'experience_mode' | 'spoiler_mode' | 'here_title_id'>>): Promise<void>
}

export function profileFromRow(row: ProfileRow): ProfileSnapshot {
    return {
        id: row.id,
        experienceMode: isExperienceMode(row.experience_mode) ? row.experience_mode : 'in_depth',
        spoilerFilter: row.spoiler_mode !== 'reveal_all',
        hereTitleId: row.here_title_id,
    }
}

export const useProfileStore = defineStore('profile', () => {
    const profile = ref<ProfileSnapshot | null>(null)
    let remote: ProfileRemote | null = null

    /** Slug of profiles.here_title_id, when set and known to the catalogue. */
    const hereSlug = computed(() => {
        const id = profile.value?.hereTitleId
        if (id == null) return null
        return useCatalogStore().slugById.get(id) ?? null
    })

    async function load(next: ProfileRemote): Promise<ProfileSnapshot | null> {
        remote = next
        try {
            const row = await next.fetch()
            profile.value = row ? profileFromRow(row) : null
        }
        catch {
            profile.value = null
        }
        return profile.value
    }

    function clear(): void {
        remote = null
        profile.value = null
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

    return { profile, hereSlug, load, clear, saveExperienceMode, saveSpoilerFilter, saveHereSlug }
})
