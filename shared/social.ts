/**
 * Friends and ranking rules (WGqbT, nj606, W4fQ4r). Pure, shared by the app
 * and the unit tests.
 */
import { EXPERIENCE_MODES, titlesForMode, type ExperienceMode, type ModeTitle } from './catalog'

function isExperienceMode(value: unknown): value is ExperienceMode {
    return typeof value === 'string' && (EXPERIENCE_MODES as readonly string[]).includes(value)
}

export interface FriendProgress {
    /** Watched titles of the friend's experience mode. */
    watched: number
    /** Titles in that mode ("22 van 61"). */
    total: number
    mode: ExperienceMode
}

/**
 * "22 van 61": the friend's watched titles counted in the friend's own
 * experience mode. Display only; badges never depend on the mode. Skipped
 * titles are not shared, so the denominator is the whole mode.
 */
export function friendProgress<T extends ModeTitle & { slug: string }>(
    watchedSlugs: readonly string[],
    mode: string | null | undefined,
    titles: readonly T[],
): FriendProgress {
    const friendMode: ExperienceMode = isExperienceMode(mode) ? mode : 'in_depth'
    const inMode = titlesForMode(titles, friendMode)
    const watched = new Set(watchedSlugs)
    return {
        watched: inMode.reduce((n, title) => (watched.has(title.slug) ? n + 1 : n), 0),
        total: inMode.length,
        mode: friendMode,
    }
}

/**
 * How far a friend is compared with you, in the friend's mode: positive =
 * the friend is ahead ("55 titels verder dan jij"), negative = behind.
 */
export function progressGap<T extends ModeTitle & { slug: string }>(
    friend: FriendProgress,
    ownWatched: ReadonlySet<string>,
    titles: readonly T[],
): number {
    const own = titlesForMode(titles, friend.mode).reduce((n, title) => (ownWatched.has(title.slug) ? n + 1 : n), 0)
    return friend.watched - own
}

export const RANKING_SCOPES = ['friends', 'global'] as const
export type RankingScope = (typeof RANKING_SCOPES)[number]

export function isRankingScope(value: unknown): value is RankingScope {
    return typeof value === 'string' && (RANKING_SCOPES as readonly string[]).includes(value)
}

export interface RankingNotice {
    /** "Iedereen" while the user is not opted in: explain and link to the privacy toggle. */
    optInExplanation: boolean
    /** Footer note on "Vrienden" (nj606): you only appear in "Iedereen" after opting in. */
    footerNote: boolean
}

/**
 * fn_leaderboard('global') only lists users with show_in_global_ranking, so a
 * user who has not opted in never sees themselves there and gets the
 * explanation instead. "Vrienden" always includes the user.
 */
export function rankingNotice(scope: RankingScope, optedIn: boolean): RankingNotice {
    return {
        optInExplanation: scope === 'global' && !optedIn,
        footerNote: scope === 'friends' && !optedIn,
    }
}
