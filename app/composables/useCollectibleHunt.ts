/**
 * The hunt at runtime: which collectible hides where right now (rules in
 * utils/collectibleHunt.ts). One state for the whole app (useState):
 *
 * - the plan of the day, seeded by the account id (a guest: a random seed
 *   kept on this device) and the local date, so every item hides in another
 *   area every day and two people never share a hunt;
 * - the slots that are on screen (EasterEggs/CollectibleSlot on a page, the
 *   one `scene` slot of a 3D view): an item shows at one of the mounted slots
 *   of its area, another one every visit;
 * - the worlds an item may hide on (the location screens, LOCATION_AREA): the
 *   worlds off Earth with a title that is watched or is "Hier ben je", so the
 *   hunt only sends people to places they have reached. A location screen
 *   mounts its slot with its location id, and an item planned for another
 *   world does not show there.
 *
 * Nothing hides while "Verborgen extra's" is off, or before the first
 * component has mounted (the extras are read from storage on the client).
 * An automated test build (runtimeConfig public.nativeStub; never deployed)
 * hides nothing on its own either: a random item on a random page would make
 * every other test a matter of luck. Tests ask for an item with `?hunt=`.
 *
 * Forced item: `?hunt=code[:area[:slot]]` puts that item in that area (or in
 * the area of the page that is open) for this visit, instead of whatever was
 * planned there. Only where useForcedExtras allows it (an admin account, or an
 * automated test build); for anyone else the query does nothing. An item that
 * was found already stays gone.
 */
import { COLLECTIBLE_AREA_IDS, type CollectibleAreaId } from '#shared/catalog/collectibles'
import { isOnEarth } from '#shared/catalog/locations'
import type { Collectible } from '#shared/schemas/collectible'
import { locations as allLocations } from '~/data/catalog'
import {
    areaEntries, areaShown, huntLabel, localDay, parseHuntForce, planHunt,
    type HuntEntry, type HuntForce, type HuntPlan, type HuntShown,
} from '~/utils/collectibleHunt'
import { getStorage, readJson, STORAGE_KEYS, writeJson } from '~/utils/storage'

interface HuntMount {
    id: number
    area: CollectibleAreaId
    slot: string
    /** The location id of a location screen (LOCATION_AREA), else null. */
    location: string | null
}

/** The worlds off Earth, once (the catalogue is static). */
const WORLDS = allLocations.filter(location => !isOnEarth(location))

/**
 * The worlds an item may hide on: off Earth, with a title that is watched or
 * is "Hier ben je" (`here`). Sorted ids, so equal pools compare equal.
 */
export function huntLocationPool(watched: ReadonlySet<string>, here: string | null): string[] {
    return WORLDS
        .filter(world => world.title_slugs.some(slug => watched.has(slug) || slug === here))
        .map(world => world.id)
        .sort()
}

interface HuntState {
    /** A component has mounted: storage has been read. */
    ready: boolean
    /** Random seed of this device (a guest's hunt). */
    deviceSeed: string | null
    /** Local date the plan is for. */
    day: string | null
    /** Slots on screen. */
    mounts: HuntMount[]
    nextId: number
    /** One random number per visit of an area; an item's slot follows from it. */
    visits: Partial<Record<CollectibleAreaId, number>>
    /** The `?hunt=` query that was checked, for whom, and whether it is allowed. */
    force: { query: string, who: string, allowed: boolean } | null
}

function newSeed(): string {
    const random = globalThis.crypto?.randomUUID?.()
    return random ?? `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
}

/** The seed of this device, made on first use. */
function deviceSeed(): string {
    const storage = getStorage()
    const stored = readJson<unknown>(storage, STORAGE_KEYS.huntSeed, null)
    if (typeof stored === 'string' && stored.length >= 8) return stored
    const seed = newSeed()
    writeJson(storage, STORAGE_KEYS.huntSeed, seed)
    return seed
}

export function useCollectibleHunt() {
    const state = useState<HuntState>('collectible-hunt', () => ({
        ready: false, deviceSeed: null, day: null, mounts: [], nextId: 0, visits: {}, force: null,
    }))
    const settings = useSettingsStore()
    const extras = useExtrasStore()
    const collectibles = useCollectiblesStore()
    const user = useSupabaseUser()
    const route = useRoute()
    const forcing = useForcedExtras()
    const config = useRuntimeConfig()
    const progress = useProgressStore()
    const here = useHereSlug()
    const { supported: webgl } = useWebglSupport()
    /** An automated test build: only forced items show. */
    const planless = config.public.nativeStub === true

    if (import.meta.client) {
        if (state.value.deviceSeed === null) state.value.deviceSeed = deviceSeed()
        if (state.value.day === null) state.value.day = localDay(new Date())
        if (getCurrentInstance()) {
            onMounted(() => {
                state.value.ready = true
            })
        }
    }

    const seedKey = computed(() => user.value?.id ?? state.value.deviceSeed ?? '')
    const active = computed(() => state.value.ready && settings.hiddenExtras && state.value.day !== null)
    const found = computed(() => new Set(extras.codes))
    const locationPool = computed(() => {
        const watched = new Set<string>()
        for (const [slug, status] of progress.statusMap) if (status === 'watched') watched.add(slug)
        return huntLocationPool(watched, here.value)
    })

    /** Where every item that is still to find hides today. */
    const plan = computed<HuntPlan>(() => (active.value && !planless
        ? planHunt({
                items: collectibles.items,
                found: found.value,
                seedKey: seedKey.value,
                day: state.value.day!,
                signedIn: Boolean(user.value),
                webgl: webgl.value === true,
                locationPool: locationPool.value,
            })
        : {}))

    // `?hunt=`: only ask who this is when the page asks to force something.
    const forceQuery = computed(() => (typeof route.query.hunt === 'string' && route.query.hunt !== '' ? route.query.hunt : null))
    if (import.meta.client) {
        watch([forceQuery, seedKey], ([query, who]) => {
            if (!query) return
            const checked = state.value.force
            if (checked && checked.query === query && checked.who === who) return
            state.value.force = { query, who, allowed: false }
            void forcing.allowed().then((allowed) => {
                const current = state.value.force
                if (current && current.query === query && current.who === who) state.value.force = { query, who, allowed }
            }, () => {})
        }, { immediate: true })
    }

    const forced = computed<HuntForce | null>(() => {
        const query = forceQuery.value
        const checked = state.value.force
        if (!query || !checked || checked.query !== query || checked.who !== seedKey.value || !checked.allowed) return null
        const force = parseHuntForce(query)
        return force && collectibles.find(force.code) ? force : null
    })

    /** The items hiding in an area right now (a forced item takes the area over). */
    function entriesFor(area: CollectibleAreaId): HuntEntry[] {
        return active.value ? areaEntries(area, collectibles.items, plan.value, found.value, forced.value) : []
    }

    /** The first item hiding in an area, or null. */
    function itemFor(area: CollectibleAreaId): HuntEntry | null {
        return entriesFor(area)[0] ?? null
    }

    /** The items of an area with the slot each shows at this visit (none while no slot of it is mounted). */
    function shownIn(area: CollectibleAreaId): HuntShown[] {
        const mounts = state.value.mounts.filter(mount => mount.area === area)
        if (mounts.length === 0) return []
        const locations = mounts.flatMap(mount => (mount.location === null ? [] : [mount.location]))
        return areaShown(area, entriesFor(area), mounts.map(mount => mount.slot), state.value.visits[area] ?? 0, locations)
    }

    /** The item a slot shows (the first, should two items pick the same slot). */
    function shownAt(area: CollectibleAreaId, slot: string): Collectible | null {
        return shownIn(area).find(entry => entry.slot === slot)?.item ?? null
    }

    /**
     * A slot came on screen (on a location screen: with its location id);
     * returns the id to hand to unmount. The first slot of an area starts a
     * new visit.
     */
    function mount(area: CollectibleAreaId, slot: string, location: string | null = null): number {
        const id = state.value.nextId + 1
        state.value.nextId = id
        if (!state.value.mounts.some(entry => entry.area === area)) state.value.visits[area] = Math.random()
        state.value.mounts.push({ id, area, slot, location })
        return id
    }

    function unmount(id: number): void {
        state.value.mounts = state.value.mounts.filter(entry => entry.id !== id)
    }

    /** Everything on screen as `code@area:slot` (the `data-hunt` test attribute). */
    const shownLabels = computed(() => COLLECTIBLE_AREA_IDS
        .flatMap(area => shownIn(area))
        .map(entry => huntLabel(entry.item.code, entry.area, entry.slot)))

    return { active, plan, forced, entriesFor, itemFor, shownIn, shownAt, mount, unmount, shownLabels }
}
