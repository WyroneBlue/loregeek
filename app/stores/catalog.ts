/**
 * Catalogue store. Titles come from the bundled, validated data
 * (app/data/catalog.ts) so the timeline works offline and for guests.
 * The slug is the client identity everywhere; the database `titles.id` is
 * only needed at the DB boundary (progress sync, profiles.here_title_id),
 * so the store keeps a slug <-> id map that is filled from Supabase.
 */
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { titlesForMode, type ExperienceMode } from '#shared/catalog'
import type { McuTitle } from '#shared/schemas'
import { mcuTitles } from '~/data/catalog'

export interface TitleIdRow {
    id: number
    slug: string
}

export const useCatalogStore = defineStore('catalog', () => {
    const titles = shallowRef<readonly McuTitle[]>(mcuTitles)
    const idBySlug = shallowRef<ReadonlyMap<string, number>>(new Map())
    const idsLoaded = ref(false)

    const bySlug = computed(() => new Map(titles.value.map(title => [title.slug, title])))
    const slugById = computed(() => new Map([...idBySlug.value].map(([slug, id]) => [id, slug])))

    function title(slug: string): McuTitle | undefined {
        return bySlug.value.get(slug)
    }

    function forMode(mode: ExperienceMode): McuTitle[] {
        return titlesForMode(titles.value, mode)
    }

    function setTitleIds(rows: readonly TitleIdRow[]): void {
        idBySlug.value = new Map(rows.map(row => [row.slug, row.id]))
        idsLoaded.value = rows.length > 0
    }

    /** Loads the slug <-> id map once; a failing or empty fetch leaves it empty. */
    async function loadTitleIds(fetchRows: () => Promise<readonly TitleIdRow[]>): Promise<void> {
        if (idsLoaded.value) return
        try {
            setTitleIds(await fetchRows())
        }
        catch {
            // Offline or no backend: the timeline keeps working on slugs alone.
        }
    }

    return { titles, idBySlug, slugById, idsLoaded, title, forMode, setTitleIds, loadTitleIds }
})
