import {
    branchViews,
    isMultiverseCode,
    summarizeBranches,
    universeSummaries,
    phaseNumber,
    type MultiverseCode,
    type UniverseSummary,
} from '#shared/catalog'
import { multiverseTitles, timelineBranches } from '~/data/catalog'

/** The five universes outside Earth-616, counted from multiverse-titles.json (bundled data). */
const SUMMARIES: readonly UniverseSummary[] = universeSummaries(multiverseTitles)

/**
 * Multiverse page state (phase 11). Multiverse titles can be ticked, but they
 * are not part of any main progress count (those only look at Earth-616 titles).
 */
export function useUniverses() {
    const catalog = useCatalogStore()
    const progress = useProgressStore()

    const universes = SUMMARIES

    function universe(code: string): UniverseSummary | null {
        return isMultiverseCode(code) ? (SUMMARIES.find(summary => summary.code === code) ?? null) : null
    }

    const watched = computed(() => {
        const set = new Set<string>()
        for (const [slug, status] of progress.statusMap) if (status === 'watched') set.add(slug)
        return set
    })

    /** Branches in display order, unlocked ones named, locked ones reduced to a phase. */
    const branches = computed(() => branchViews(timelineBranches, watched.value, slug => phaseNumber(catalog.title(slug)?.phase ?? null)))
    const branchSummary = computed(() => summarizeBranches(branches.value))

    function watchedIn(code: MultiverseCode): number {
        return universe(code)?.titles.filter(title => watched.value.has(title.slug)).length ?? 0
    }

    /** Name of a branch's source title; only ever called for unlocked branches. */
    function sourceTitleName(slug: string): string {
        return catalog.title(slug)?.title ?? multiverseTitles.find(title => title.slug === slug)?.title ?? slug
    }

    return { universes, universe, branches, branchSummary, watched, watchedIn, sourceTitleName }
}
