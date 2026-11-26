import { prerequisiteChain, type PrerequisiteIndex } from './prerequisites'

/**
 * Recap ("Wat vooraf ging") levels:
 * - for_me: the latest titles the user watched before this one ("de laatste titels die jij zag"),
 *   prerequisites first. Default level.
 * - detailed: everything this title needs (the recursive prerequisite chain).
 * - missed: the part of that chain the user has not watched.
 */
export const RECAP_LEVELS = ['for_me', 'detailed', 'missed'] as const
export type RecapLevel = (typeof RECAP_LEVELS)[number]

/** How many recently watched titles "Voor mij" shows. */
export const FOR_ME_LIMIT = 2

export interface RecapDefaultInput {
    slug: string
    /** Target of the last "Direct instappen" jump (settings store), if any. */
    jumpInTarget: string | null
    /** The "Hier ben je" anchor: profiles.here_title_id when signed in, the jump target for guests. */
    anchorSlug: string | null
}

/**
 * Default level: always "Voor mij", except for the title the user jumped in at
 * ("Direct instappen"), which opens on "Alleen gemist". The level never
 * switches by itself after that (no jump to "detailed" when nothing is missed).
 */
export function defaultRecapLevel(input: RecapDefaultInput): RecapLevel {
    const isJumpTarget = input.jumpInTarget !== null
        && input.jumpInTarget === input.slug
        && input.anchorSlug === input.slug
    return isJumpTarget ? 'missed' : 'for_me'
}

export interface RecapItem {
    slug: string
    /** Published recap text; null when no recap is published for that title yet. */
    summary: string | null
    watched: boolean
}

export type RecapLevels = Record<RecapLevel, RecapItem[]>

export interface RecapInput {
    target: string
    /** Titles in release order; "before the target" is read from here. */
    ordered: readonly string[]
    index: PrerequisiteIndex
    /** Published recaps only (slug -> text); drafts and prerequisite-only stubs are left out. */
    summaries: ReadonlyMap<string, string>
    watched: ReadonlySet<string>
}

export function buildRecapLevels(input: RecapInput): RecapLevels {
    const position = new Map(input.ordered.map((slug, i) => [slug, i]))
    const chain = prerequisiteChain(input.target, input.index, { order: position })
    const chainSet = new Set(chain)
    const item = (slug: string): RecapItem => ({
        slug,
        summary: input.summaries.get(slug) ?? null,
        watched: input.watched.has(slug),
    })

    const targetIndex = position.get(input.target) ?? -1
    const before = targetIndex === -1 ? [] : input.ordered.slice(0, targetIndex)
    const seenWithRecap = before.filter(slug => input.watched.has(slug) && input.summaries.has(slug)).reverse()
    const forMe = [
        ...seenWithRecap.filter(slug => chainSet.has(slug)),
        ...seenWithRecap.filter(slug => !chainSet.has(slug)),
    ].slice(0, FOR_ME_LIMIT)

    return {
        for_me: forMe.map(item),
        detailed: chain.map(item),
        missed: chain.filter(slug => !input.watched.has(slug)).map(item),
    }
}

/**
 * The level the "Wat vooraf ging" row on the title page opens and describes:
 * the default level, but only when it has recap text ("Voor mij", or
 * "Alleen gemist" after a jump-in). There is no fallback to "Gedetailleerd":
 * that level holds titles the user has not seen, which the row must not
 * suggest as "what came before for you". Null hides the row; the sheet itself
 * (deep link) still opens on the default level with its empty state.
 */
export function recapRowLevel(levels: RecapLevels, defaultLevel: RecapLevel): RecapLevel | null {
    return levels[defaultLevel].some(item => item.summary) ? defaultLevel : null
}

/**
 * Footnote under the recap sheet: only "Voor mij" is built from watched titles
 * ("Bevat alleen titels die je al hebt gezien"). "Gedetailleerd" and "Alleen
 * gemist" can hold unwatched titles ("Bevat ook titels die je nog niet zag").
 * Null for an empty level (the empty state says enough).
 */
export function recapNoteKey(level: RecapLevel, itemCount: number): 'noteForMe' | 'noteUnwatched' | null {
    if (itemCount === 0) return null
    return level === 'for_me' ? 'noteForMe' : 'noteUnwatched'
}

/** Reading time for the recap texts, at least one minute. */
export function readingMinutes(items: readonly RecapItem[], wordsPerMinute = 100): number {
    const words = items.reduce((sum, entry) => sum + (entry.summary?.split(/\s+/).filter(Boolean).length ?? 0), 0)
    return Math.max(1, Math.ceil(words / wordsPerMinute))
}

/**
 * The "Wat vooraf ging" row on the title page shows only for a title with a
 * published recap (d3TY0: Doomsday has none, so no row). The RecapSheet empty
 * state stays reachable through the deep link (?recap=1).
 */
export function hasPublishedRecap(slug: string, summaries: ReadonlyMap<string, string>): boolean {
    return Boolean(summaries.get(slug))
}
