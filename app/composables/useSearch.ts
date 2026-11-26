import { isInMode, normalizeForSearch, searchTitles, sortTitles, suggestTitle } from '#shared/catalog'
import type { AnyTitle } from '#shared/schemas'
import { multiverseTitles } from '~/data/catalog'

export interface SearchResult {
    title: AnyTitle
    /** "2008 · Film · Phase 1": title facts only, never a synopsis. */
    meta: string
    status: TitleStatus
}

/**
 * Local search over the catalogue in the current mode. Spoiler-safe: results
 * carry only title, meta and watch status. When nothing matches it also
 * offers a "did you mean" title, titles that exist outside the current mode
 * and multiverse titles.
 */
export function useSearch(query: Ref<string>) {
    const { t } = useI18n()
    const catalog = useCatalogStore()
    const settings = useSettingsStore()
    const progress = useProgressStore()

    const searching = computed(() => normalizeForSearch(query.value) !== '')
    const modeTitles = computed(() => sortTitles(catalog.forMode(settings.mode), 'release'))

    function describe(title: AnyTitle): SearchResult {
        const parts = [title.release_date.slice(0, 4), t(typeLabelKey(title.type))]
        if (title.phase) parts.push(t(phaseLabelKey(title.phase)))
        return { title, meta: parts.join(' · '), status: progress.statusOf(title.slug) }
    }

    const results = computed(() => searchTitles(modeTitles.value, query.value).map(describe))
    const noResults = computed(() => searching.value && results.value.length === 0)

    const suggestion = computed(() => {
        if (!noResults.value) return null
        const match = suggestTitle(modeTitles.value, query.value)
        return match ? describe(match) : null
    })

    /** Matches that exist in the catalogue but not in the current mode. */
    const outOfMode = computed(() => {
        if (!noResults.value || settings.mode === 'extreme') return []
        const outside = sortTitles(catalog.titles.filter(title => !isInMode(title, settings.mode)), 'release')
        return searchTitles(outside, query.value, { limit: 3 })
    })

    /** Multiverse titles by name; a typo still finds them. */
    const multiverse = computed(() => {
        if (!noResults.value) return []
        const exact = searchTitles(multiverseTitles, query.value, { limit: 3 })
        if (exact.length > 0) return exact
        return multiverseTitles.filter(title => suggestTitle([title], query.value) !== null).slice(0, 3)
    })

    return { results, searching, noResults, suggestion, outOfMode, multiverse }
}
