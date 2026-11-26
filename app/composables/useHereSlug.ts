import { selectHereSlug, sortTitles } from '#shared/catalog'

/**
 * "Hier ben je": the next-up title in the active mode (release order). With a
 * jump-in anchor the search starts there; without one it is simply the first
 * open title. Title page, location panel and phone sheet all use this, so
 * "visible because it is next up" means the same everywhere.
 */
export function useHereSlug() {
    const catalog = useCatalogStore()
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const anchor = useHereAnchor()
    return computed(() => selectHereSlug(sortTitles(catalog.forMode(settings.mode), 'release'), progress.watchStatusOf, anchor.value))
}
