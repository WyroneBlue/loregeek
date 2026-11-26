/**
 * Everything the profile screen (sYP7n / t7WkIb) shows, derived from the
 * local-first stores: level and XP, the three stats, progress per phase, the
 * poster collection, a read-only badge preview and the last watched titles.
 *
 * Counts follow the user's experience mode ("3 van 61" in Hoofdverhaal).
 * Badges are mode-independent (build plan SHOULD 3) and evaluated read-only
 * from local progress until phase 8 brings user_badges (earned dates).
 */
import {
    evaluateBadges,
    isJourneyComplete,
    MAIN_PHASES,
    phaseNumber,
    runtimeTotal,
    sortTitles,
    type BadgeEvaluation,
} from '#shared/catalog'
import { levelName, levelProgress, watchXp } from '#shared/xp'
import type { McuTitle } from '#shared/schemas'
import { badges } from '~/data/catalog'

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
    const profile = useProfileStore()
    const { user } = useAuth()

    const signedIn = computed(() => !!user.value)
    const modeTitles = computed(() => sortTitles(catalog.forMode(settings.mode), settings.order))
    const watchedSet = computed(() => new Set(
        Object.entries(progress.entries).filter(([, entry]) => entry.status === 'watched').map(([slug]) => slug),
    ))

    const summary = computed(() => progress.summary(modeTitles.value.map(title => title.slug)))
    const hoursWatched = computed(() => Math.round(runtimeTotal(modeTitles.value.filter(title => watchedSet.value.has(title.slug))).hours))
    const remaining = computed(() => Math.max(0, summary.value.total - summary.value.watched))

    /**
     * profiles.xp_total is the source of truth for accounts (triggers add badge,
     * quiz and rating XP); it is only refreshed on load, so a fresh tick counts
     * through the local watch XP until then. Guests only have watch XP.
     */
    const localWatchXp = computed(() => catalog.titles.reduce((xp, title) => (watchedSet.value.has(title.slug) ? xp + watchXp(title.type) : xp), 0))
    const xp = computed(() => (signedIn.value ? Math.max(profile.profile?.xpTotal ?? 0, localWatchXp.value) : localWatchXp.value))
    const level = computed(() => levelProgress(xp.value))
    const levelTitle = computed(() => levelName(level.value.level))
    const xpToNext = computed(() => level.value.needed - level.value.current)

    const phases = computed<PhaseRow[]>(() => MAIN_PHASES.map((label) => {
        const n = phaseNumber(label) ?? 0
        const inPhase = modeTitles.value.filter(title => title.phase === label)
        const sum = progress.summary(inPhase.map(title => title.slug))
        return { n, watched: sum.watched, total: sum.total }
    }).filter(row => row.total > 0))

    const collection = computed<CollectionItem[]>(() => modeTitles.value.map(title => ({ title, watched: watchedSet.value.has(title.slug) })))

    const badgeEvaluations = computed<BadgeEvaluation[]>(() => evaluateBadges(badges, {
        watched: watchedSet.value,
        recapsRead: new Set(),
        easterEggsFound: new Set(),
    }))
    const earnedCount = computed(() => badgeEvaluations.value.filter(e => e.earned).length)
    const badgePreview = computed(() => {
        const rank = (e: BadgeEvaluation) => {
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
        xp,
        level,
        levelTitle,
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
