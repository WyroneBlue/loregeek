import type { TitleType } from './schemas/title'

export const XP_PER_LEVEL = 500

/** XP per event. Streak XP no longer exists. */
export const XP_VALUES = {
    movie: 100,
    series: 150,
    badge: 200,
    quiz_correct: 25,
    rating: 25,
} as const

/** Level name ranges, inclusive; the last range is open-ended. */
export const LEVEL_NAMES = [
    { name: 'Recruit', min: 1, max: 5 },
    { name: 'Agent', min: 6, max: 10 },
    { name: 'Avenger', min: 11, max: 15 },
    { name: 'Guardian', min: 16, max: 20 },
    { name: 'Eternal', min: 21, max: Number.POSITIVE_INFINITY },
] as const

export type LevelName = (typeof LEVEL_NAMES)[number]['name']

export function levelFromXp(xp: number): number {
    return Math.max(1, Math.floor(xp / XP_PER_LEVEL) + 1)
}

export function levelName(level: number): LevelName {
    return LEVEL_NAMES.find(range => level >= range.min && level <= range.max)?.name ?? 'Eternal'
}

export interface LevelProgress {
    level: number
    /** XP earned inside the current level. */
    current: number
    /** XP a level spans. */
    needed: number
    /** 0-100 */
    percent: number
}

export function levelProgress(xp: number): LevelProgress {
    const level = levelFromXp(xp)
    const current = Math.max(0, xp - (level - 1) * XP_PER_LEVEL)
    return { level, current, needed: XP_PER_LEVEL, percent: Math.round((current / XP_PER_LEVEL) * 100) }
}

/** Series earn series XP; movies and specials earn movie XP. */
export function watchXp(type: TitleType): number {
    return type === 'series' ? XP_VALUES.series : XP_VALUES.movie
}

/** A watch change that the server has not confirmed yet (status before and after). */
export interface UnconfirmedWatchChange {
    /** Status the server last knew; undefined when unknown (treated as not watched). */
    from: string | undefined
    to: string
    type: TitleType
}

/**
 * Optimistic XP of watch changes the server has not counted yet: +100/+150
 * when a title becomes watched, -100/-150 when a watched title is undone.
 * The DB triggers (trg_progress_xp) are the source of truth; this only fills
 * the gap until profiles.xp_total is refetched.
 */
export function pendingXpDelta(changes: readonly UnconfirmedWatchChange[]): number {
    let delta = 0
    for (const change of changes) {
        const before = change.from === 'watched'
        const after = change.to === 'watched'
        if (before === after) continue
        delta += after ? watchXp(change.type) : -watchXp(change.type)
    }
    return delta
}

/** profiles.xp_total plus the optimistic delta; never below 0. */
export function optimisticXp(xpTotal: number, delta: number): number {
    return Math.max(0, xpTotal + delta)
}

/** The new level when `next` XP reaches a higher level than `previous`, else null. */
export function detectLevelUp(previous: number, next: number): number | null {
    const before = levelFromXp(previous)
    const after = levelFromXp(next)
    return after > before ? after : null
}
