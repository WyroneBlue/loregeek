/**
 * Hidden extras (phase 11): the six Infinity Stones, The Watcher, Stan Lee and
 * the Snap. Pure rules shared by the extras store, the badge evaluation and
 * the tests. The codes match easter_egg_discoveries.code.
 *
 * Discoveries are client-reported on purpose (see docs/build-plan.md,
 * "Review decision after phase 8"): the user inserts their own rows.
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

export const OTHER_EXTRA_CODES = ['the_watcher', 'stan_lee', 'snap'] as const
export type OtherExtraCode = (typeof OTHER_EXTRA_CODES)[number]

export const EXTRA_CODES = [...STONE_CODES, ...OTHER_EXTRA_CODES] as const
export type ExtraCode = (typeof EXTRA_CODES)[number]

export function isExtraCode(value: unknown): value is ExtraCode {
    return typeof value === 'string' && (EXTRA_CODES as readonly string[]).includes(value)
}

export function isStoneCode(value: unknown): value is StoneCode {
    return typeof value === 'string' && (STONE_CODES as readonly string[]).includes(value)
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
    for (const code of EXTRA_CODES) {
        const g = guest[code]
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

export interface ExtrasCounts {
    stonesFound: number
    stonesTotal: number
    othersFound: number
    othersTotal: number
    found: number
    total: number
    allStones: boolean
}

export function extrasCounts(map: DiscoveryMap): ExtrasCounts {
    const stonesFound = STONE_CODES.filter(code => map[code]).length
    const othersFound = OTHER_EXTRA_CODES.filter(code => map[code]).length
    return {
        stonesFound,
        stonesTotal: STONE_CODES.length,
        othersFound,
        othersTotal: OTHER_EXTRA_CODES.length,
        found: stonesFound + othersFound,
        total: EXTRA_CODES.length,
        allStones: stonesFound === STONE_CODES.length,
    }
}

/** The Snap fires once, when the sixth stone is found and the Snap is not in the map yet. */
export function shouldSnap(map: DiscoveryMap): boolean {
    return extrasCounts(map).allStones && !map.snap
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

/** Reads a stored map defensively (unknown codes and malformed entries are dropped). */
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
