/**
 * Multiverse page rules (phase 11). Universes and their counts come from
 * multiverse-titles.json (Fox 13, Sony 6, Raimi 3, Amazing 2, Blade 3); these
 * titles never count toward the main progress. Timeline branches are named
 * only once the title they come from is watched; a locked branch carries just
 * the phase of that title and never its name.
 */
import { MULTIVERSE_UNIVERSE_CODES } from '../schemas/title'
import type { MultiverseTitle, TimelineBranch } from '../schemas'

export type MultiverseCode = (typeof MULTIVERSE_UNIVERSE_CODES)[number]

export interface UniverseSummary {
    code: MultiverseCode
    count: number
    firstYear: number | null
    lastYear: number | null
    /** Slug of the first title, whose poster represents the universe. */
    posterSlug: string | null
    titles: MultiverseTitle[]
}

/** The five universes outside Earth-616, in the frame's order, from the titles file. */
export function universeSummaries(titles: readonly MultiverseTitle[]): UniverseSummary[] {
    return MULTIVERSE_UNIVERSE_CODES.map((code) => {
        const list = titles
            .filter(title => title.universe_code === code)
            .sort((a, b) => a.release_date.localeCompare(b.release_date))
        const years = list.map(title => Number(title.release_date.slice(0, 4)))
        return {
            code,
            count: list.length,
            firstYear: years.length ? Math.min(...years) : null,
            lastYear: years.length ? Math.max(...years) : null,
            posterSlug: list[0]?.slug ?? null,
            titles: list,
        }
    })
}

export function isMultiverseCode(value: string): value is MultiverseCode {
    return (MULTIVERSE_UNIVERSE_CODES as readonly string[]).includes(value)
}

export interface BranchLocked {
    /** Opaque ("locked-3"); never the branch id, which names the event. */
    id: string
    unlocked: false
    /** Main phase (1-6) of the title this branch comes from; null when that title has no phase. */
    phase: number | null
}

export interface BranchUnlocked {
    id: string
    unlocked: true
    name: string
    sourceSlug: string
    phase: number | null
}

export type BranchView = BranchLocked | BranchUnlocked

/**
 * A branch unlocks when the title it comes from is watched. `phaseOf` gives the
 * phase of a source title (catalogue titles only). Order: phase, then place on
 * the timeline; branches without a phase go last.
 */
export function branchViews(
    branches: readonly TimelineBranch[],
    watched: ReadonlySet<string>,
    phaseOf: (slug: string) => number | null,
): BranchView[] {
    return branches
        .map((branch) => ({ branch, phase: phaseOf(branch.source_title_slug) }))
        .sort((a, b) => (a.phase ?? 99) - (b.phase ?? 99) || a.branch.chronology_point - b.branch.chronology_point)
        .map(({ branch, phase }, index): BranchView => watched.has(branch.source_title_slug)
            ? { id: branch.id, unlocked: true, name: branch.event_name, sourceSlug: branch.source_title_slug, phase }
            // The id of a locked branch is opaque: ids are slugs and would name the event.
            : { id: `locked-${index}`, unlocked: false, phase })
}

export interface BranchSummary {
    total: number
    unlockedCount: number
    unlocked: BranchUnlocked[]
    /** The first locked branches that get their own line. */
    lockedShown: BranchLocked[]
    /** Locked branches folded into "En nog N, in Fase 4 en 5". */
    lockedRest: number
    lockedRestPhases: number[]
}

export const LOCKED_BRANCHES_SHOWN = 3

export function summarizeBranches(views: readonly BranchView[]): BranchSummary {
    const unlocked = views.filter((view): view is BranchUnlocked => view.unlocked)
    const locked = views.filter((view): view is BranchLocked => !view.unlocked)
    const rest = locked.slice(LOCKED_BRANCHES_SHOWN)
    const phases = [...new Set(rest.map(view => view.phase).filter((phase): phase is number => phase !== null))].sort((a, b) => a - b)
    return {
        total: views.length,
        unlockedCount: unlocked.length,
        unlocked,
        lockedShown: locked.slice(0, LOCKED_BRANCHES_SHOWN),
        lockedRest: rest.length,
        lockedRestPhases: phases,
    }
}
