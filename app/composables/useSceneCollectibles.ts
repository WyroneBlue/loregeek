/**
 * The collectibles hidden in a 3D scene (the 3D timeline, a world or the
 * Earth globe on a location screen; utils/stoneModel.ts): whatever the hunt
 * planned for this scene's area today (useCollectibleHunt), usually nothing
 * or one item. On a world (`scene_location`) only the item planned for that
 * very world shows (`locationId`); a forced item shows on any world. An item hides only while
 * "Verborgen extra's" is on and it has not been found yet, and only after
 * mount. Every page visit hides it somewhere else (one seed per item per
 * mount).
 *
 * The canvas gets `sceneStones` (HiddenStone per entry); the page puts one
 * invisible HTML button (EasterEggs/SpotButton) over each item in view,
 * `stoneButtons`, clipped to the free zone like The Watcher's button, so it
 * never reaches over the band or a panel.
 *
 * Forced place: `?stones=turn,depth,height` (three numbers 0..1) hides every
 * item of the scene at that place, so Playwright (or an admin checking the
 * scene) knows where to look; `?hunt=code:area` decides which item it is
 * (useCollectibleHunt). Both only work where useForcedExtras allows it (E2E
 * builds, or a signed-in admin); everyone else keeps the plan and the random
 * places. The items start at their random place and move once it is allowed.
 * `data-stones` (dev and E2E builds only) just lists the hidden codes, and
 * `data-hunt` the same as `code@area:slot`.
 */
import type { MaybeRefOrGetter } from 'vue'
import type { CollectibleAreaId } from '#shared/catalog/collectibles'
import type { WatcherScreen } from '~/types/universe'
import { huntLabel } from '~/utils/collectibleHunt'
import { parseStoneSeed, rollStoneSeed, type SceneStone, type StoneSeed } from '~/utils/stoneModel'
import { WATCHER_BUTTON_MIN } from '~/utils/watcherModel'

/** The 3D areas of the hunt (COLLECTIBLE_AREAS, kind `scene`): the 3D timeline, a world and the globe on a location screen. */
export type SceneAreaId = Extract<CollectibleAreaId, `scene_${string}`>

/** The one slot of a scene area (COLLECTIBLE_AREAS). */
const SCENE_SLOT = 'scene'

export interface StoneButton {
    code: string
    /** Where its button goes (clipped to the free zone), null while it is out of view. */
    screen: WatcherScreen | null
}

export interface SceneCollectiblesOptions {
    /** The world on screen (`scene_location`): only the item planned for it shows. */
    locationId?: MaybeRefOrGetter<string | null | undefined>
    /** False while the scene is not on screen (a page that shows one of two scenes); default true. */
    active?: MaybeRefOrGetter<boolean>
}

export function useSceneCollectibles(
    area: SceneAreaId,
    /** Distance from a viewport point to the edge of the free zone (useSceneInsets). */
    freeZoneClearance: (clientX: number, clientY: number) => number,
    options: SceneCollectiblesOptions = {},
) {
    const hunt = useCollectibleHunt()
    const route = useRoute()
    const config = useRuntimeConfig()
    const { discover } = useEasterEggs()
    const forcedExtras = useForcedExtras()

    const locationId = computed(() => toValue(options.locationId) ?? null)
    const active = computed(() => toValue(options.active) ?? true)

    // The scene is the area's one slot: on screen while this page is (with its world, on a location screen).
    let mountId: number | null = null
    let mounted = false
    let unmounted = false
    function remount() {
        if (mountId !== null) hunt.unmount(mountId)
        mountId = mounted && active.value ? hunt.mount(area, SCENE_SLOT, locationId.value) : null
    }
    onMounted(() => {
        mounted = true
        remount()
    })
    // Primitive sources only: the slot follows the world and the scene being on screen.
    watch([active, locationId], remount)
    onUnmounted(() => {
        unmounted = true
        mounted = false
        if (mountId !== null) hunt.unmount(mountId)
        mountId = null
    })

    // One random place per item per visit.
    const seeds = new Map<string, StoneSeed>()
    function seedOf(code: string): StoneSeed {
        let seed = seeds.get(code)
        if (!seed) {
            seed = rollStoneSeed(Math.random)
            seeds.set(code, seed)
        }
        return seed
    }

    // `?stones=` replaces them, only where forcing extras is allowed (E2E builds, admins).
    const forcedSeed = shallowRef<StoneSeed | null>(null)
    const query = route.query.stones
    const asked = typeof query === 'string' ? parseStoneSeed(query) : null
    if (import.meta.client && asked) {
        void forcedExtras.allowed().then((allowed) => {
            // Not after the page has gone (it may also resolve before mount: that is fine).
            if (allowed && !unmounted) forcedSeed.value = asked
        }, () => {})
    }

    // Test attributes only expose (dev and E2E builds), they never force anything.
    const hooks = import.meta.dev || config.public.nativeStub === true

    // An item bound to another world never shows here, also while two location screens overlap in a page switch.
    const hidden = computed(() => (active.value
        ? hunt.shownIn(area).filter(entry => entry.location === undefined || entry.location === locationId.value).map(entry => entry.item)
        : []))

    const screens = shallowReactive<Record<string, WatcherScreen | null | undefined>>({})
    // The pointer on an item (canvas), or on its button, or keyboard focus, brings it out.
    const hovers = shallowReactive<Record<string, boolean | undefined>>({})
    const peeks = shallowReactive<Record<string, boolean | undefined>>({})

    const sceneStones = computed<SceneStone[]>(() => hidden.value.map(item => ({
        code: item.code,
        model: item.model,
        colour: item.colour,
        seed: forcedSeed.value ? { ...forcedSeed.value } : seedOf(item.code),
        revealed: Boolean(hovers[item.code] || peeks[item.code]),
    })))

    /** Same rule as The Watcher's button: only in the free zone, clipped to the room there (min. 44px). */
    function inZone(screen: WatcherScreen | null | undefined): WatcherScreen | null {
        if (!screen) return null
        const room = freeZoneClearance(screen.x, screen.y) * 2
        if (room < WATCHER_BUTTON_MIN) return null
        return { ...screen, size: Math.min(screen.size, room) }
    }

    const stoneButtons = computed<StoneButton[]>(() => hidden.value.map(item => ({ code: item.code, screen: inZone(screens[item.code]) })))

    /** Test hooks (dev and E2E builds only): the codes hidden in the scene right now, and the same as `code@area:slot`. */
    const stonesAttr = computed(() => (hooks ? hidden.value.map(item => item.code).join(',') : undefined))
    const huntAttr = computed(() => (hooks ? hidden.value.map(item => huntLabel(item.code, area, SCENE_SLOT)).join(',') : undefined))

    function onFound(code: string) {
        void discover(code)
    }

    function onScreen(code: string, screen: WatcherScreen | null) {
        screens[code] = screen
    }

    function onHover(code: string, over: boolean) {
        hovers[code] = over
    }

    function onPeek(code: string, on: boolean) {
        peeks[code] = on
    }

    return { sceneStones, stoneButtons, stonesAttr, huntAttr, onFound, onScreen, onHover, onPeek }
}
