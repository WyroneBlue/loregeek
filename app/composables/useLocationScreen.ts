import { EARTH_ID, isNameLocked, isOnEarth, locationRouteKey, type TitleLocationChip } from '#shared/catalog'
import type { Location } from '#shared/schemas'
import { orderLocationsByChronology } from '~/composables/usePlanetMode'
import { locations as allLocations } from '~/data/catalog'
import { firstQueryValue, locationLabel, locationScreenRoute, locationScreenState } from '~/utils/locationScreen'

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

/** A pin on the globe, for the keyboard and screen-reader place list. */
export interface EarthPlaceItem {
    id: string
    /** The place name, or "Verborgen plek" while its name is locked. */
    label: string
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
    /** The title Back leads to (also after a pin switch on the globe). */
    const backSlug = computed(() => state.value.backSlug)
    const backSlugTitle = computed(() => (backSlug.value ? catalog.title(backSlug.value) ?? null : null))

    /** "Verborgen plek", numbered when the origin title has two or more locked places. */
    function hiddenName(index: number | null): string {
        return index === null ? t('location.hiddenName') : t('location.hiddenNameNumbered', { n: index })
    }
    const hiddenLabel = computed(() => hiddenName(state.value.hiddenIndex))

    /** Back target of the not-found state too (the title the link came from, if it exists). */
    const backPath = computed(() => state.value.backPath)
    const backTitle = computed(() => {
        if (backSlugTitle.value) return backSlugTitle.value.title
        const slug = backPath.value.startsWith('/title/') ? from.value : null
        return slug ? catalog.title(slug)?.title ?? null : null
    })
    const backLabel = computed(() => (backTitle.value ? t('location.back', { title: backTitle.value }) : t('location.backTimeline')))
    /** Mobile pill: just the title name (or "Tijdlijn"). */
    const backShortLabel = computed(() => backTitle.value ?? t('nav.timeline'))

    const switcherHeading = computed(() => (backSlugTitle.value ? t('location.inTitle', { title: backSlugTitle.value.title }) : ''))
    const switcherItems = computed<LocationSwitcherItem[]>(() => state.value.switcher.flatMap((chip) => {
        const place = allLocations.find(entry => entry.id === chip.id)
        if (!place) return []
        const hidden = chip.kind === 'locked'
        return [{
            id: chip.id,
            kind: chip.kind,
            label: hidden ? hiddenName(chip.hiddenIndex) : locationLabel(place, t),
            typeLabel: t(`location.type_${place.type}`),
            parentLabel: !hidden && chip.onEarth ? t('location.onEarth') : null,
            to: locationScreenRoute(chip.key, backSlug.value),
            current: chip.id === location.value?.id,
        }]
    }))

    /** The world the scene draws; a place on Earth (or Earth itself) gets the globe. */
    const sceneLocation = computed<Location | null>(() => {
        const place = location.value
        if (!place || !isOnEarth(place)) return place
        return allLocations.find(entry => entry.id === EARTH_ID) ?? place
    })

    /** Earth variant (uTVdg callout 6): the globe with a pin per place. */
    const isEarth = computed(() => Boolean(location.value && isOnEarth(location.value)))
    /** The pin on the globe: none in the whole-Earth state (the earth location itself). */
    const selectedPin = computed(() => (location.value && location.value.id !== EARTH_ID && isEarth.value ? location.value.id : null))

    /** Places on Earth with coordinates, in story order (the pins). */
    const earthPins = computed(() => orderLocationsByChronology(
        allLocations.filter(place => place.parent_code === EARTH_ID && place.lat != null && place.lng != null),
        catalog.titles,
    ))
    const viewer = computed(() => ({ watched: watched.value, spoilerFilterOn: settings.spoilerFilter }))
    /** Ids of the pins whose name is locked for this viewer (no label on the globe, uTVdg rule 9). */
    const lockedPinIds = computed(() => earthPins.value.filter(place => isNameLocked(place, viewer.value)).map(place => place.id))
    /**
     * What the globe draws with: a locked place loses its name and texts before
     * it reaches the scene, so no label texture can ever contain the name.
     */
    const globePlaces = computed<Location[]>(() => {
        const lockedIds = new Set(lockedPinIds.value)
        return earthPins.value.map(place => (lockedIds.has(place.id)
            ? { ...place, name: '', description_safe: '', description: '' }
            : place))
    })
    /** Second label line per pin ("17 titels"); empty for a locked pin. */
    const globeLabels = computed<Record<string, string>>(() => {
        const lockedIds = new Set(lockedPinIds.value)
        return Object.fromEntries(earthPins.value.map((place) => {
            if (lockedIds.has(place.id)) return [place.id, '']
            const n = place.title_slugs.filter(slug => catalog.title(slug)).length
            return [place.id, t('location.titles', { n }, n)]
        }))
    })
    /** The keyboard and screen-reader list of every pin, masked while locked. */
    const earthPlaceItems = computed<EarthPlaceItem[]>(() => {
        const lockedIds = new Set(lockedPinIds.value)
        return earthPins.value.map((place) => {
            const hidden = lockedIds.has(place.id)
            const current = place.id === location.value?.id
            return {
                id: place.id,
                label: hidden ? (current ? hiddenLabel.value : t('location.hiddenName')) : locationLabel(place, t),
                to: locationScreenRoute(locationRouteKey(place, hidden), backSlug.value),
                current,
            }
        })
    })
    /** Route of a pin by id (a click on the globe); null for an unknown id. */
    function pinRoute(id: string): ReturnType<typeof locationScreenRoute> | null {
        return earthPlaceItems.value.find(item => item.id === id)?.to ?? null
    }
    /** "Hele aarde": the earth location, keeping the title Back leads to. */
    const wholeEarthRoute = computed(() => locationScreenRoute(EARTH_ID, backSlug.value))

    /** Tab title: never the name while the lock holds, even after "Toch tonen". */
    const documentTitle = computed(() => {
        if (!location.value) return t('location.notFoundTitle')
        return locked.value ? hiddenLabel.value : locationLabel(location.value, t)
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
        backSlug,
        isEarth,
        selectedPin,
        globePlaces,
        globeLabels,
        lockedPinIds,
        earthPlaceItems,
        pinRoute,
        wholeEarthRoute,
        backPath,
        backLabel,
        backShortLabel,
        switcherHeading,
        switcherItems,
        documentTitle,
        canonicalKey: computed(() => state.value.canonicalKey),
    }
}
