import { EARTH_ID, isOnEarth, type TitleLocationChip } from '#shared/catalog'
import type { Location } from '#shared/schemas'
import { locations as allLocations } from '~/data/catalog'
import { firstQueryValue, locationScreenRoute, locationScreenState } from '~/utils/locationScreen'

export interface LocationSwitcherItem {
    id: string
    kind: TitleLocationChip['kind']
    /** The place name, or "Verborgen plek (n)" while its name is locked. */
    label: string
    /** "Rijk", "Constructie" (the type stays visible while locked). */
    typeLabel: string
    /** Muted "Aarde" after a pin on Earth (never on a locked chip). */
    parentLabel: string | null
    to: ReturnType<typeof locationScreenRoute>
    current: boolean
}

/**
 * State of /location/<key>?from=<slug> (uTVdg): the place, the name lock and
 * its neutral labels, the origin title, Back and the switcher row. Keeps the
 * address bar on the canonical key: the alias while the name is locked for
 * this viewer, the plain id otherwise (router.replace, ?from= kept), so a
 * locked name never shows in the URL, also on a shared link.
 */
export function useLocationScreen() {
    const route = useRoute()
    const router = useRouter()
    const { t } = useI18n()
    const catalog = useCatalogStore()
    const progress = useProgressStore()
    const settings = useSettingsStore()

    const key = computed(() => String(route.params.code ?? ''))
    const from = computed(() => firstQueryValue(route.query.from))

    const watched = computed(() => {
        const set = new Set<string>()
        for (const [slug, status] of progress.statusMap) if (status === 'watched') set.add(slug)
        return set
    })

    const state = computed(() => locationScreenState({
        key: key.value,
        from: from.value,
        locations: allLocations,
        viewer: { watched: watched.value, spoilerFilterOn: settings.spoilerFilter },
        titleExists: slug => Boolean(catalog.title(slug)),
    }))

    const location = computed<Location | null>(() => state.value.location)
    const locked = computed(() => state.value.locked)
    const originSlug = computed(() => state.value.originSlug)
    const originTitle = computed(() => (originSlug.value ? catalog.title(originSlug.value) ?? null : null))

    /** "Verborgen plek", numbered when the origin title has two or more locked places. */
    function hiddenName(index: number | null): string {
        return index === null ? t('location.hiddenName') : t('location.hiddenNameNumbered', { n: index })
    }
    const hiddenLabel = computed(() => hiddenName(state.value.hiddenIndex))

    /** Back target of the not-found state too (the title the link came from, if it exists). */
    const backPath = computed(() => state.value.backPath)
    const backTitle = computed(() => {
        if (originTitle.value) return originTitle.value.title
        const slug = backPath.value.startsWith('/title/') ? from.value : null
        return slug ? catalog.title(slug)?.title ?? null : null
    })
    const backLabel = computed(() => (backTitle.value ? t('location.back', { title: backTitle.value }) : t('location.backTimeline')))
    /** Mobile pill: just the title name (or "Tijdlijn"). */
    const backShortLabel = computed(() => backTitle.value ?? t('nav.timeline'))

    const switcherHeading = computed(() => (originTitle.value ? t('location.inTitle', { title: originTitle.value.title }) : ''))
    const switcherItems = computed<LocationSwitcherItem[]>(() => state.value.switcher.flatMap((chip) => {
        const place = allLocations.find(entry => entry.id === chip.id)
        if (!place) return []
        const hidden = chip.kind === 'locked'
        return [{
            id: chip.id,
            kind: chip.kind,
            label: hidden ? hiddenName(chip.hiddenIndex) : place.name,
            typeLabel: t(`location.type_${place.type}`),
            parentLabel: !hidden && chip.onEarth ? t('location.onEarth') : null,
            to: locationScreenRoute(chip.key, originSlug.value),
            current: chip.id === location.value?.id,
        }]
    }))

    /**
     * The world the scene draws. Phase 3 gives places on Earth the globe; until
     * then they show the Earth itself.
     */
    const sceneLocation = computed<Location | null>(() => {
        const place = location.value
        if (!place || !isOnEarth(place)) return place
        return allLocations.find(entry => entry.id === EARTH_ID) ?? place
    })

    /** Tab title: never the name while the lock holds, even after "Toch tonen". */
    const documentTitle = computed(() => {
        if (!location.value) return t('location.notFoundTitle')
        return locked.value ? hiddenLabel.value : location.value.name
    })

    // Canonical key in the address bar (also when the lock changes while the screen is open).
    watch(() => [key.value, state.value.canonicalKey] as const, ([current, canonical]) => {
        if (!canonical || canonical === current) return
        void router.replace({ path: `/location/${encodeURIComponent(canonical)}`, query: route.query, hash: route.hash })
    }, { immediate: true })

    return {
        location,
        sceneLocation,
        locked,
        hiddenLabel,
        originSlug,
        originTitle,
        backPath,
        backLabel,
        backShortLabel,
        switcherHeading,
        switcherItems,
        documentTitle,
        canonicalKey: computed(() => state.value.canonicalKey),
    }
}
