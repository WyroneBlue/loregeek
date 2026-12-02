import { prerequisiteChain, type PrerequisiteIndex } from './prerequisites'

/**
 * "Wat vooraf ging" has two tabs:
 * - story ("Jouw verhaal"): one AI-written story of the whole chain, built
 *   from the viewer's own progress (shared/catalog/recapStory.ts). Only with
 *   AI available; guests see a sign-in prompt there.
 * - per_title ("Per titel"): the curated recap of every title in the chain,
 *   in release order, with an "Alleen gemist" filter. Always available.
 *
 * The sheet opens on the story when AI is available and on the list
 * otherwise, and never switches tab by itself after that.
 */
export const RECAP_TABS = ['story', 'per_title'] as const
export type RecapTab = (typeof RECAP_TABS)[number]

export interface RecapItem {
    slug: string
    /** Published recap text; null when no recap is published for that title yet. */
    summary: string | null
    watched: boolean
}

export interface RecapInput {
    target: string
    /** Titles in release order; the chain is sorted by it. */
    ordered: readonly string[]
    index: PrerequisiteIndex
    /** Published recaps only (slug -> text); drafts and prerequisite-only stubs are left out. */
    summaries: ReadonlyMap<string, string>
    watched: ReadonlySet<string>
}

/** Every title the target needs (recursive chain), in release order, with its recap text. */
export function buildRecapList(input: RecapInput): RecapItem[] {
    const position = new Map(input.ordered.map((slug, i) => [slug, i]))
    return prerequisiteChain(input.target, input.index, { order: position }).map(slug => ({
        slug,
        summary: input.summaries.get(slug) ?? null,
        watched: input.watched.has(slug),
    }))
}

/** The list for the current filter: everything, or only the titles not watched. */
export function filterRecapList<T extends RecapItem>(items: readonly T[], onlyMissed: boolean): T[] {
    return onlyMissed ? items.filter(item => !item.watched) : [...items]
}

/**
 * The "Wat vooraf ging" row on the title page: shown while the title is not
 * watched and its chain has at least one recap text, also when the title
 * itself has no recap of its own (Doomsday once its prerequisites have text).
 */
export function recapRowVisible(items: readonly RecapItem[], targetWatched: boolean): boolean {
    return !targetWatched && items.some(item => item.summary)
}

/** Tab the sheet opens on: the story whenever its tab is shown, the list otherwise. */
export function defaultRecapTab(storyTabShown: boolean): RecapTab {
    return storyTabShown ? 'story' : 'per_title'
}

/** Footnote under the list: only when it shows titles the viewer has not seen. */
export function recapListNote(items: readonly RecapItem[]): 'noteUnwatched' | null {
    return items.some(item => !item.watched) ? 'noteUnwatched' : null
}

/** Reading time for the recap texts, at least one minute. */
export function readingMinutes(items: readonly RecapItem[], wordsPerMinute = 100): number {
    const words = items.reduce((sum, entry) => sum + (entry.summary?.split(/\s+/).filter(Boolean).length ?? 0), 0)
    return Math.max(1, Math.ceil(words / wordsPerMinute))
}

/** Reading time of a story of about `words` words, at least one minute. */
export function storyMinutes(words: number, wordsPerMinute = 100): number {
    return Math.max(1, Math.ceil(words / wordsPerMinute))
}
