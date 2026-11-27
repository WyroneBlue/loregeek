/**
 * Hidden extras: the collectibles (data, shared/catalog/collectibles.ts: the
 * six Infinity Stones for the MCU), The Watcher, Stan Lee and the Snap. Pure
 * rules shared by the extras store, the badge evaluation and the tests. The
 * codes match easter_egg_discoveries.code.
 *
 * Discoveries are client-reported on purpose (see docs/build-plan.md,
 * "Review decision after phase 8"): the user inserts their own rows.
 *
 * Which collectibles exist is the admin's choice, so a stored discovery is
 * kept for any well-formed code: an item that is disabled today (or that this
 * device has not loaded yet) is still found once it shows up in the list.
 */
import type { Collectible } from '../schemas/collectible'
import { DEFAULT_COLLECTIBLES, NON_COLLECTIBLE_EXTRA_CODES, SNAP_SET } from './collectibles'

/**
 * The six MCU stones as they were stored before collectibles became data.
 * Only the conversion of the pre-rebuild guest state needs this list; the
 * live list of items is the collectibles store's.
 */
export const STONE_CODES = [
    'space_stone',
    'mind_stone',
    'reality_stone',
    'power_stone',
    'time_stone',
    'soul_stone',
] as const
export type StoneCode = (typeof STONE_CODES)[number]

/** Extras that are not collectibles. */
export const OTHER_EXTRA_CODES = NON_COLLECTIBLE_EXTRA_CODES
export type OtherExtraCode = (typeof OTHER_EXTRA_CODES)[number]

/** A discovery code: a collectible's code, or one of OTHER_EXTRA_CODES. */
export type ExtraCode = string

const EXTRA_CODE = /^[a-z0-9]+(?:_[a-z0-9]+)*$/
const EXTRA_CODE_MAX = 40

/** A well-formed discovery code (snake_case, at most 40 characters), whether or not an item has it today. */
export function isExtraCode(value: unknown): value is ExtraCode {
    return typeof value === 'string' && value.length <= EXTRA_CODE_MAX && EXTRA_CODE.test(value)
}

/** One discovery: when it was first found and how often it has been found since. */
export interface Discovery {
    foundAt: string
    count: number
}

export type DiscoveryMap = Partial<Record<ExtraCode, Discovery>>

/** Records a discovery; a repeat keeps the first date and adds one to the count. */
export function recordDiscovery(map: DiscoveryMap, code: ExtraCode, at: string): { map: DiscoveryMap, first: boolean } {
    const existing = map[code]
    const next: Discovery = existing ? { foundAt: existing.foundAt, count: existing.count + 1 } : { foundAt: at, count: 1 }
    return { map: { ...map, [code]: next }, first: !existing }
}

/** Guest -> account merge: earliest date, counts add up. */
export function mergeGuestDiscoveries(account: DiscoveryMap, guest: DiscoveryMap): DiscoveryMap {
    const out: DiscoveryMap = { ...account }
    for (const [code, g] of Object.entries(guest)) {
        if (!g) continue
        const a = account[code]
        out[code] = a
            ? { foundAt: a.foundAt <= g.foundAt ? a.foundAt : g.foundAt, count: a.count + g.count }
            : { ...g }
    }
    return out
}

/** Server rows win over a cached copy, except for codes with a local change that was not sent yet. */
export function mergeServerDiscoveries(server: DiscoveryMap, local: DiscoveryMap, unsent: ReadonlySet<ExtraCode>): DiscoveryMap {
    const out: DiscoveryMap = { ...server }
    for (const code of unsent) {
        const l = local[code]
        if (!l) continue
        const s = server[code]
        out[code] = s ? { foundAt: s.foundAt <= l.foundAt ? s.foundAt : l.foundAt, count: Math.max(s.count, l.count) } : l
    }
    return out
}

/** How many items of one set were found. */
export interface SetCount {
    set: string
    found: number
    total: number
}

export interface ExtrasCounts {
    /** Collectibles found, of the ones that exist now. */
    itemsFound: number
    itemsTotal: number
    /** The same per set, sets in the order of their first item. */
    sets: SetCount[]
    othersFound: number
    othersTotal: number
    found: number
    total: number
    /** Every item of SNAP_SET is found (and the set is not empty). */
    snapReady: boolean
}

/**
 * Counts for `items`: the enabled collectibles of the active franchise (the
 * built-in MCU set when the caller has no list).
 */
export function extrasCounts(map: DiscoveryMap, items: readonly Collectible[] = DEFAULT_COLLECTIBLES): ExtrasCounts {
    const sets: SetCount[] = []
    for (const item of items) {
        let entry = sets.find(candidate => candidate.set === item.set)
        if (!entry) {
            entry = { set: item.set, found: 0, total: 0 }
            sets.push(entry)
        }
        entry.total++
        if (map[item.code]) entry.found++
    }
    const itemsFound = sets.reduce((sum, entry) => sum + entry.found, 0)
    const othersFound = OTHER_EXTRA_CODES.filter(code => map[code]).length
    const snapSet = sets.find(entry => entry.set === SNAP_SET)
    return {
        itemsFound,
        itemsTotal: items.length,
        sets,
        othersFound,
        othersTotal: OTHER_EXTRA_CODES.length,
        found: itemsFound + othersFound,
        total: items.length + OTHER_EXTRA_CODES.length,
        snapReady: snapSet !== undefined && snapSet.found === snapSet.total,
    }
}

/** The Snap fires once, when the last item of SNAP_SET is found and the Snap is not in the map yet. */
export function shouldSnap(map: DiscoveryMap, items: readonly Collectible[] = DEFAULT_COLLECTIBLES): boolean {
    return extrasCounts(map, items).snapReady && !map.snap
}

/** Old guest state (`lorely:easter-eggs`): 'the-watcher' / 'stan-lee-cameo' and a stones record. */
export function legacyToDiscoveries(raw: unknown, at: string): DiscoveryMap {
    const out: DiscoveryMap = {}
    if (!raw || typeof raw !== 'object') return out
    const state = raw as { discoveredEggs?: unknown, infinityStones?: unknown }
    const eggs = Array.isArray(state.discoveredEggs) ? state.discoveredEggs : []
    if (eggs.includes('the-watcher')) out.the_watcher = { foundAt: at, count: 1 }
    if (eggs.includes('stan-lee-cameo')) out.stan_lee = { foundAt: at, count: 1 }
    const stones = state.infinityStones && typeof state.infinityStones === 'object' ? state.infinityStones as Record<string, unknown> : {}
    for (const code of STONE_CODES) {
        if (stones[code.replace('_stone', '')] === true) out[code] = { foundAt: at, count: 1 }
    }
    return out
}

/** Reads a stored map defensively: malformed codes and entries are dropped, any well-formed code is kept. */
export function sanitizeDiscoveries(raw: unknown): DiscoveryMap {
    const out: DiscoveryMap = {}
    if (!raw || typeof raw !== 'object') return out
    for (const [code, value] of Object.entries(raw as Record<string, unknown>)) {
        if (!isExtraCode(code) || !value || typeof value !== 'object') continue
        const { foundAt, count } = value as { foundAt?: unknown, count?: unknown }
        if (typeof foundAt !== 'string' || typeof count !== 'number' || !Number.isFinite(count) || count < 1) continue
        out[code] = { foundAt, count: Math.floor(count) }
    }
    return out
}
