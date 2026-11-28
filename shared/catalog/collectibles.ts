/**
 * Where collectibles can hide (shared by the admin panel, the server's
 * validation and the client's hunt). An area is a part of the app; a slot is
 * a designed spot in it where a `<EasterEggsCollectibleSlot>` sits in the
 * page (2D areas) or a seeded place in a 3D scene (scene areas, one slot
 * named `scene`). Slots never move content: they sit at the end of a page or
 * in free space that is already there.
 *
 * The built-in MCU set below is the fallback when the collectibles cannot be
 * loaded (offline before the first load); the `collectibles` table holds the
 * same six items as seed data, and the admin panel manages the rest.
 */
import type { Collectible } from '../schemas/collectible'

export type CollectibleAreaKind = 'page' | 'scene'

export interface CollectibleArea {
    kind: CollectibleAreaKind
    /** `account`: only for a signed-in user (the page needs an account). */
    audience: 'all' | 'account'
    /** Slot codes in this area, in the order the admin panel lists them. */
    slots: readonly string[]
    /**
     * Weight in the daily draw of random items. The 3D timeline and the
     * location screens weigh more, so on most days one to three items hide in
     * a 3D view (the real 3D models are the showpiece), and the rest spread
     * over the pages. The Earth globe weighs as a page: it is one of the
     * location screens too, and every place on Earth shares it.
     */
    weight: number
}

export const COLLECTIBLE_AREAS = {
    'home': { kind: 'page', audience: 'all', slots: ['page_end', 'section_heading'], weight: 1 },
    'timeline_list': { kind: 'page', audience: 'all', slots: ['list_end', 'progress_header'], weight: 1 },
    'title': { kind: 'page', audience: 'all', slots: ['page_end', 'facts_heading'], weight: 1 },
    'search': { kind: 'page', audience: 'all', slots: ['prompt', 'empty_state'], weight: 1 },
    'quiz': { kind: 'page', audience: 'all', slots: ['page_end'], weight: 1 },
    'profile': { kind: 'page', audience: 'all', slots: ['page_end', 'header_side'], weight: 1 },
    'badges': { kind: 'page', audience: 'all', slots: ['page_end'], weight: 1 },
    'settings': { kind: 'page', audience: 'all', slots: ['about_end'], weight: 1 },
    'explore': { kind: 'page', audience: 'all', slots: ['page_end'], weight: 1 },
    'multiverse': { kind: 'page', audience: 'all', slots: ['page_end'], weight: 1 },
    'legal': { kind: 'page', audience: 'all', slots: ['page_end'], weight: 1 },
    'community': { kind: 'page', audience: 'account', slots: ['page_end'], weight: 1 },
    'notifications': { kind: 'page', audience: 'account', slots: ['page_end'], weight: 1 },
    'scene_universe': { kind: 'scene', audience: 'all', slots: ['scene'], weight: 4 },
    /** A world on a location screen (/location/<id>): the hunt also picks which one (LOCATION_AREA). */
    'scene_location': { kind: 'scene', audience: 'all', slots: ['scene'], weight: 3 },
    /** The Earth globe on a location screen (any place on Earth). */
    'scene_earth': { kind: 'scene', audience: 'all', slots: ['scene'], weight: 1 },
} as const satisfies Record<string, CollectibleArea>

export type CollectibleAreaId = keyof typeof COLLECTIBLE_AREAS

export const COLLECTIBLE_AREA_IDS = Object.keys(COLLECTIBLE_AREAS) as CollectibleAreaId[]

export function isCollectibleArea(value: unknown): value is CollectibleAreaId {
    return typeof value === 'string' && Object.hasOwn(COLLECTIBLE_AREAS, value)
}

/**
 * The area that lives on many screens, one per world: an item planned there
 * also gets the one location it hides at today (utils/collectibleHunt.ts).
 */
export const LOCATION_AREA = 'scene_location' satisfies CollectibleAreaId

/**
 * Where each built-in item lives in the story (location ids from
 * data/locations.json). The hunt never hides an item on its own story
 * location: finding the Soul Stone on Vormir would be no find at all.
 * Editorial choice, by the films:
 * - space_stone: the Tesseract sits in Asgard's vault (Thor: The Dark World,
 *   Ragnarok) and on Earth with S.H.I.E.L.D., opening the portal over New York
 *   (The Avengers).
 * - mind_stone: Loki's sceptre and Vision, all on Earth: New York (The
 *   Avengers), Sokovia (Age of Ultron) and Wakanda, where Thanos takes it
 *   (Infinity War).
 * - reality_stone: the Aether on Svartalfheim and in Greenwich, London (The
 *   Dark World), then with the Collector on Knowhere (Infinity War).
 * - power_stone: the Orb on Morag and kept by the Nova Corps on Xandar
 *   (Guardians of the Galaxy).
 * - time_stone: the Eye of Agamotto at Kamar-Taj and the New York Sanctum
 *   (Doctor Strange), handed to Thanos on Titan (Infinity War).
 * - soul_stone: Vormir.
 * Places on Earth never get the item anyway (the pool is the worlds off
 * Earth), but they are listed so the table reads true. Admin items without an
 * entry have no story location.
 */
export const COLLECTIBLE_STORY_LOCATIONS: Readonly<Record<string, readonly string[]>> = {
    space_stone: ['asgard', 'earth', 'new-york-sanctum'],
    mind_stone: ['earth', 'new-york-sanctum', 'sokovia', 'wakanda'],
    reality_stone: ['svartalfheim', 'london', 'knowhere'],
    power_stone: ['morag', 'xandar'],
    time_stone: ['kamar-taj', 'new-york-sanctum', 'titan'],
    soul_stone: ['vormir'],
}

/** Whether `slot` is one of `area`'s slots. */
export function isCollectibleSlot(area: CollectibleAreaId, slot: string): boolean {
    return (COLLECTIBLE_AREAS[area].slots as readonly string[]).includes(slot)
}

/** Extras that are not collectibles (fixed codes; the discovery table allows them besides the collectibles). */
export const NON_COLLECTIBLE_EXTRA_CODES = ['the_watcher', 'stan_lee', 'snap'] as const

/** The set whose completion is the Snap (MCU). */
export const SNAP_SET = 'infinity_stones'

const STONES_MODEL = '/models/stones/infinity-stones.glb'

/** The MCU stones as seeded in the `collectibles` table (also the offline fallback). */
export const DEFAULT_COLLECTIBLES: readonly Collectible[] = [
    { code: 'space_stone', node: 'Space Stone', colour: '#3278FF', en: 'Space Stone', nl: 'Space Stone' },
    { code: 'mind_stone', node: 'Mind Stone', colour: '#FFC428', en: 'Mind Stone', nl: 'Mind Stone' },
    { code: 'reality_stone', node: 'Reality Stone', colour: '#EB232D', en: 'Reality Stone', nl: 'Reality Stone' },
    { code: 'power_stone', node: 'Power Stone', colour: '#AF46FF', en: 'Power Stone', nl: 'Power Stone' },
    { code: 'time_stone', node: 'Time Stone', colour: '#2DDC5F', en: 'Time Stone', nl: 'Time Stone' },
    { code: 'soul_stone', node: 'Soul Stone', colour: '#FF8219', en: 'Soul Stone', nl: 'Soul Stone' },
].map((stone, index) => ({
    code: stone.code,
    franchise: 'mcu',
    set: SNAP_SET,
    names: { en: stone.en, nl: stone.nl },
    model: { url: STONES_MODEL, node: stone.node },
    colour: stone.colour,
    placement: { mode: 'random' as const },
    sort_order: index + 1,
    enabled: true,
}))
