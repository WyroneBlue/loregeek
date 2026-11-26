/**
 * Everything the profile screen (sYP7n / t7WkIb) shows, derived from the
 * local-first stores: level and XP, the three stats, progress per phase, the
 * poster collection, a read-only badge preview and the last watched titles.
 *
 * Counts follow the user's experience mode ("3 van 61" in Hoofdverhaal).
 * Badges are mode-independent (build plan SHOULD 3): useBadges() combines the
 * rules with user_badges (earned dates), recaps read and extras found.
 * XP and level come from useLevel() (xp_total plus the optimistic delta).
 */
import {
    approxHoursLabel,
    isJourneyComplete,
    MAIN_PHASES,
    phaseNumber,
    runtimeTotal,
    sortTitles,
} from '#shared/catalog'
import type { McuTitle } from '#shared/schemas'
import type { BadgeView } from '~/composables/useBadges'

/** Locked badges shown first in the preview (t7WkIb), after the earned ones. */
const PREVIEW_ORDER = ['caps_shield', 'half_way', 'infinity_saga', 'multiverse', 'lore_master', 'completionist']

export interface PhaseRow {
    n: number
    watched: number
    total: number
}

export interface CollectionItem {
    title: McuTitle
    watched: boolean
}

export interface RecentItem {
    title: McuTitle
    at: string
}

export function useProfileOverview() {
    const settings = useSettingsStore()
    const progress = useProgressStore()
    const catalog = useCatalogStore()
    const { user } = useAuth()
    const level = useLevel()
    const badgeViews = useBadges()

    const signedIn = computed(() => !!user.value)
    const modeTitles = computed(() => sortTitles(catalog.forMode(settings.mode), settings.order))
    const watchedSet = computed(() => new Set(
        Object.entries(progress.entries).filter(([, entry]) => entry.status === 'watched').map(([slug]) => slug),
    ))

    const summary = computed(() => progress.summary(modeTitles.value.map(title => title.slug)))
    /** "± 12": runtimes are never exact, so hours are always shown as an approximation. */
    const hoursWatched = computed(() => approxHoursLabel(runtimeTotal(modeTitles.value.filter(title => watchedSet.value.has(title.slug)))))
    const remaining = computed(() => Math.max(0, summary.value.total - summary.value.watched))

    const xpToNext = computed(() => level.level.value.needed - level.level.value.current)

    const phases = computed<PhaseRow[]>(() => MAIN_PHASES.map((label) => {
        const n = phaseNumber(label) ?? 0
        const inPhase = modeTitles.value.filter(title => title.phase === label)
        const sum = progress.summary(inPhase.map(title => title.slug))
        return { n, watched: sum.watched, total: sum.total }
    }).filter(row => row.total > 0))

    const collection = computed<CollectionItem[]>(() => modeTitles.value.map(title => ({ title, watched: watchedSet.value.has(title.slug) })))

    const badgeEvaluations = badgeViews.views
    const earnedCount = badgeViews.earnedCount
    const badgePreview = computed(() => {
        const rank = (e: BadgeView) => {
            if (e.earned) return e.badge.sort_order - 1000
            const index = PREVIEW_ORDER.indexOf(e.badge.code)
            return index >= 0 ? index : 100 + e.badge.sort_order
        }
        return [...badgeEvaluations.value].sort((a, b) => rank(a) - rank(b)).slice(0, 8)
    })

    const recent = computed<RecentItem[]>(() => Object.entries(progress.entries)
        .filter(([, entry]) => entry.status === 'watched')
        .sort(([, a], [, b]) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
        .map(([slug, entry]) => ({ title: catalog.title(slug), at: entry.at }))
        .filter((item): item is RecentItem => !!item.title)
        .slice(0, 3))

    const journeyComplete = computed(() => isJourneyComplete(catalog.titles, progress.statusMap))

    return {
        signedIn,
        modeTitles,
        summary,
        hoursWatched,
        remaining,
        xp: level.xp,
        level: level.level,
        levelTitle: level.levelTitle,
        xpToNext,
        phases,
        collection,
        badgeEvaluations,
        badgePreview,
        earnedCount,
        recent,
        journeyComplete,
    }
}
