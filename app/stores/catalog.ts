/**
 * Catalogue store. Titles come from the bundled, validated data
 * (app/data/catalog.ts) so the timeline works offline and for guests.
 * The slug is the client identity everywhere; the database `titles.id` is
 * only needed at the DB boundary (progress sync, profiles.here_title_id),
 * so the store keeps a slug <-> id map that is filled from Supabase.
 */
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { localizeTitles, titlesForMode, type ExperienceMode } from '#shared/catalog'
import { OVERLAY_FIELDS, overlayTitles } from '#shared/catalog/overlay'
import type { McuTitle, MultiverseTitle } from '#shared/schemas'
import { mcuTitles, multiverseTitles } from '~/data/catalog'
import { readJson, removeKey, STORAGE_KEYS, writeJson, type KeyValueStorage } from '~/utils/storage'

/** `titles` columns the overlay needs (slug is the match key). */
export const OVERLAY_SELECT = ['slug', ...OVERLAY_FIELDS].join(', ')

const OVERLAY_CACHE_VERSION = 1

export interface TitleIdRow {
    id: number
    slug: string
}

export const useCatalogStore = defineStore('catalog', () => {
    /** Bundled titles with the DB overlay, before the poster and synopsis follow the locale. */
    const baseTitles = shallowRef<readonly McuTitle[]>(mcuTitles)
    /** Interface language; set by plugins/i18n-sync.client.ts. */
    const locale = ref('en')
    /** Titles with the poster and synopsis of the active language (English fallback). */
    const titles = computed<readonly McuTitle[]>(() => localizeTitles(baseTitles.value, locale.value))
    /** Titles outside Earth-616 (bundled only, no overlay), localized the same way. */
    const multiverse = computed<readonly MultiverseTitle[]>(() => localizeTitles(multiverseTitles, locale.value))
    const idBySlug = shallowRef<ReadonlyMap<string, number>>(new Map())
    const idsLoaded = ref(false)
    const overlayApplied = ref(false)
    let overlayStarted = false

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

    /**
     * Merges `titles` rows over the bundled titles (shared/catalog/overlay.ts:
     * DB wins per slug, invalid rows and unknown slugs are dropped). The bundled
     * array is always the base, so applying twice never stacks edits.
     */
    function applyOverlay(rows: readonly unknown[]): void {
        baseTitles.value = overlayTitles(mcuTitles, rows).titles as McuTitle[]
        overlayApplied.value = true
    }

    /**
     * Once per session, without blocking: the bundled data renders first, the
     * last good overlay (cache) is applied right away, then the fresh rows
     * replace it. Offline or a failing fetch keeps whatever is on screen, silently.
     */
    async function loadOverlay(fetchRows: () => Promise<readonly unknown[]>, storage: KeyValueStorage | null = null): Promise<void> {
        if (overlayStarted) return
        overlayStarted = true
        const cached = readJson<{ v?: number, rows?: unknown }>(storage, STORAGE_KEYS.catalogOverlay, {})
        if (cached.v === OVERLAY_CACHE_VERSION && Array.isArray(cached.rows)) applyOverlay(cached.rows)
        try {
            const rows = await fetchRows()
            applyOverlay(rows)
            if (rows.length > 0) writeJson(storage, STORAGE_KEYS.catalogOverlay, { v: OVERLAY_CACHE_VERSION, rows })
            else removeKey(storage, STORAGE_KEYS.catalogOverlay)
        }
        catch {
            // Offline or no backend: keep the bundled (or cached) titles.
        }
    }

    function setLocale(code: string): void {
        locale.value = code
    }

    return { titles, multiverse, locale, idBySlug, slugById, idsLoaded, overlayApplied, title, forMode, setTitleIds, loadTitleIds, applyOverlay, loadOverlay, setLocale }
})
