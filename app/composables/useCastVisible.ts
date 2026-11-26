import { isCastVisible } from '#shared/catalog'

/**
 * Whether cast-like details of a title (cast list, SpoilerGuard character and
 * team keywords) may be shown: watched, next up, revealed this session ("Toon
 * toch", one reveal for synopsis and cast) or the spoiler filter is off.
 */
export function useCastVisible(slug: MaybeRefOrGetter<string>) {
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const hereSlug = useHereSlug()
    const { isCovered } = useSpoilerFilter()
    return computed(() => {
        const current = toValue(slug)
        return isCastVisible({
            spoilerFilterOn: settings.spoilerFilter,
            watched: progress.statusOf(current) === 'watched',
            isHere: hereSlug.value === current,
            revealed: !isCovered(current),
        })
    })
}
