/**
 * Where the collectibles hide today (pure; useCollectibleHunt wraps it).
 *
 * - A `fixed` item sits in its area (at its slot, or at a random slot of that
 *   area when the slot is null).
 * - A `random` item picks another area every day: every open area gets a key
 *   from a hash of `seedKey|day|code|area`, weighted by the area's weight
 *   (the 3D scenes weigh more, so on most days one to three items hide in a
 *   3D view), and the item takes its best area that is still free. One item
 *   per area; fixed items reserve theirs first; only when every open area is
 *   taken do items share one.
 * - Items are planned one by one in `sort_order`, each with its own ranking,
 *   and a found item keeps its area reserved for the day. So finding one item
 *   never moves the others.
 * - Guests never get an `account` area and a device without WebGL never gets
 *   a `scene` area.
 *
 * In an area the item shows at another slot every visit (pickSlot). The
 * seed key is the account id (or a random seed kept on the device), so two
 * people have different hunts and nobody can tell another where to look.
 */
import {
    COLLECTIBLE_AREA_IDS, COLLECTIBLE_AREAS, isCollectibleArea, isCollectibleSlot,
    type CollectibleArea, type CollectibleAreaId,
} from '#shared/catalog/collectibles'
import type { Collectible } from '#shared/schemas/collectible'

export interface HuntPlace {
    area: CollectibleAreaId
    /** The slot the admin fixed, or null for a random slot of the area every visit. */
    slot: string | null
}

/** Where every item that can still be found hides today, by code. */
export type HuntPlan = Record<string, HuntPlace>

export interface HuntInput {
    items: readonly Collectible[]
    /** Codes that were found already (never planned, but they keep their area for the day). */
    found: ReadonlySet<string>
    /** The account id, or the random seed of this device. */
    seedKey: string
    /** Local date, `YYYY-MM-DD` (localDay). */
    day: string
    signedIn: boolean
    webgl: boolean
}

/** A number in (0, 1) from a string, the same on every device (FNV-1a with a final mix). */
export function hashUnit(text: string): number {
    let hash = 0x811c9dc5
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i)
        hash = Math.imul(hash, 0x01000193)
    }
    hash ^= hash >>> 16
    hash = Math.imul(hash, 0x85ebca6b)
    hash ^= hash >>> 13
    hash = Math.imul(hash, 0xc2b2ae35)
    hash ^= hash >>> 16
    return ((hash >>> 0) + 0.5) / 4294967296
}

/** The local date of `date` as `YYYY-MM-DD`. */
export function localDay(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${date.getFullYear()}-${month}-${day}`
}

/** Whether this visitor can reach the area at all. */
export function areaOpen(area: CollectibleAreaId, signedIn: boolean, webgl: boolean): boolean {
    const { audience, kind }: CollectibleArea = COLLECTIBLE_AREAS[area]
    if (audience === 'account' && !signedIn) return false
    if (kind === 'scene' && !webgl) return false
    return true
}

/**
 * The open areas for one item on one day, best first. The key of an area is
 * `u ^ (1 / weight)` with `u` the hash of `seedKey|day|code|area`: a weighted
 * draw without replacement, so an area of weight 4 comes first four times as
 * often as an area of weight 1.
 */
export function rankAreas(code: string, seedKey: string, day: string, areas: readonly CollectibleAreaId[]): CollectibleAreaId[] {
    return areas
        .map(area => ({ area, key: hashUnit(`${seedKey}|${day}|${code}|${area}`) ** (1 / COLLECTIBLE_AREAS[area].weight) }))
        .sort((a, b) => b.key - a.key || a.area.localeCompare(b.area))
        .map(entry => entry.area)
}

export function planHunt(input: HuntInput): HuntPlan {
    const open = COLLECTIBLE_AREA_IDS.filter(area => areaOpen(area, input.signedIn, input.webgl))
    const items = input.items
        .filter(item => item.enabled)
        .sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code))
    const taken = new Map<CollectibleAreaId, number>()
    const places = new Map<string, HuntPlace>()

    function take(code: string, area: CollectibleAreaId, slot: string | null) {
        taken.set(area, (taken.get(area) ?? 0) + 1)
        places.set(code, { area, slot })
    }

    // Fixed items first: they reserve their area, whatever the order of the items.
    for (const item of items) {
        if (item.placement.mode !== 'fixed') continue
        const { area, slot } = item.placement
        if (!isCollectibleArea(area) || !open.includes(area)) continue
        take(item.code, area, slot !== null && isCollectibleSlot(area, slot) ? slot : null)
    }

    for (const item of items) {
        if (item.placement.mode !== 'random' || open.length === 0) continue
        const ranked = rankAreas(item.code, input.seedKey, input.day, open)
        // The best free area; with every area taken, the best of the least crowded ones.
        const fewest = Math.min(...ranked.map(area => taken.get(area) ?? 0))
        const area = ranked.find(candidate => (taken.get(candidate) ?? 0) === fewest)!
        take(item.code, area, null)
    }

    const plan: HuntPlan = {}
    for (const item of items) {
        const place = places.get(item.code)
        if (place && !input.found.has(item.code)) plan[item.code] = place
    }
    return plan
}

/**
 * The slot an item shows at this visit: its fixed slot when that is mounted,
 * otherwise a random mounted slot of the area (`roll` in [0, 1), one per
 * visit), or null while the page has none of the area's slots mounted.
 */
export function pickSlot(area: CollectibleAreaId, slot: string | null, mounted: readonly string[], roll: number): string | null {
    const slots = (COLLECTIBLE_AREAS[area].slots as readonly string[]).filter(candidate => mounted.includes(candidate))
    if (slots.length === 0) return null
    if (slot !== null && slots.includes(slot)) return slot
    const unit = Number.isFinite(roll) ? Math.min(1, Math.max(0, roll)) : 0
    return slots[Math.min(slots.length - 1, Math.floor(unit * slots.length))]!
}

export interface HuntForce {
    code: string
    /** The area to show it in; null = the area of the page that is open. */
    area: CollectibleAreaId | null
    slot: string | null
}

const CODE = /^[a-z0-9]+(?:_[a-z0-9]+)*$/

/**
 * The admin and test hook `?hunt=code[:area[:slot]]`: that item, in that area
 * (or the open page's own area) at that slot (or any slot). Null when the
 * value is not a code, names an unknown area or a slot the area does not have.
 */
export function parseHuntForce(value: string): HuntForce | null {
    const parts = value.split(':').map(part => part.trim())
    if (parts.length > 3) return null
    const [code, area, slot] = parts as [string, string | undefined, string | undefined]
    if (!CODE.test(code)) return null
    if (area === undefined) return { code, area: null, slot: null }
    if (!isCollectibleArea(area)) return null
    if (slot === undefined) return { code, area, slot: null }
    if (!isCollectibleSlot(area, slot)) return null
    return { code, area, slot }
}

/** An item hiding in an area, and the slot the admin fixed for it (null: any slot). */
export interface HuntEntry {
    item: Collectible
    slot: string | null
}

/**
 * The items hiding in `area` right now. A forced item (`?hunt=`, already
 * checked to be allowed) takes over its area, or every area when it names
 * none: only that item hides there, and it is not at its planned place as
 * well. An item that was found stays gone, forced or not. `items` are the
 * enabled items of the franchise; a force for a code that is not among them
 * does nothing.
 */
export function areaEntries(
    area: CollectibleAreaId,
    items: readonly Collectible[],
    plan: HuntPlan,
    found: ReadonlySet<string>,
    force: HuntForce | null,
): HuntEntry[] {
    const forced = force ? items.find(item => item.code === force.code) : undefined
    if (force && forced && (force.area === null || force.area === area)) {
        return found.has(forced.code) ? [] : [{ item: forced, slot: force.slot }]
    }
    const entries: HuntEntry[] = []
    for (const item of items) {
        if (item === forced || found.has(item.code)) continue
        const place = plan[item.code]
        if (place?.area === area) entries.push({ item, slot: place.slot })
    }
    return entries
}

/** An item that is on screen: at this slot of this area. */
export interface HuntShown {
    item: Collectible
    area: CollectibleAreaId
    slot: string
}

/**
 * Where the items of an area show this visit: each at its fixed slot or at a
 * mounted slot picked by the visit's own random number (`visit`, one per
 * visit of the area) and the item's code, so the slot stays put for the whole
 * visit and differs from visit to visit. Nothing while no slot is mounted.
 */
export function areaShown(area: CollectibleAreaId, entries: readonly HuntEntry[], mounted: readonly string[], visit: number): HuntShown[] {
    const shown: HuntShown[] = []
    for (const entry of entries) {
        const slot = pickSlot(area, entry.slot, mounted, hashUnit(`${visit}|${entry.item.code}`))
        if (slot !== null) shown.push({ item: entry.item, area, slot })
    }
    return shown
}

/** One entry of the `data-hunt` test attribute. */
export function huntLabel(code: string, area: string, slot: string): string {
    return `${code}@${area}:${slot}`
}
