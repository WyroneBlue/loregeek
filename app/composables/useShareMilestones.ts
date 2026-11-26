/**
 * Share-card content per milestone (U7KkSB): a finished phase, an earned
 * badge, the finished journey, or plain progress. Titles come only from the
 * user's own watched set (selectShareTitles), copy comes from i18n and there
 * is never a synopsis or anything about what is next.
 */
import { approxHoursLabel, MAIN_PHASES, isJourneyComplete, JOURNEY_MODE, phaseNumber, runtimeTotal, sortTitles } from '#shared/catalog'
import { XP_VALUES } from '#shared/xp'
import { MAX_SHARE_POSTERS, selectShareTitles } from '#shared/share'
import type { McuTitle } from '#shared/schemas'
import type { ShareCardContent } from '~/composables/useShareCard'

export type ShareMilestone =
    | { kind: 'phase'; n: number }
    | { kind: 'badge'; code: string }
    | { kind: 'journey' }
    | { kind: 'progress' }

/** The phase badge that belongs to a finished phase, if any. */
const PHASE_BADGE: Record<number, string> = { 1: 'caps_shield' }

export function useShareMilestones() {
    const { t } = useI18n()
    const catalog = useCatalogStore()
    const progress = useProgressStore()
    const settings = useSettingsStore()
    const profile = useProfileStore()
    const badges = useBadges()

    const byline = computed(() => {
        const current = profile.profile
        if (!current) return null
        const name = current.displayName || current.username
        if (!name) return null
        return current.username && current.username !== name ? `${name} · @${current.username}` : name
    })

    const modeTitles = computed(() => sortTitles(catalog.forMode(settings.mode), settings.order))
    const isWatched = (slug: string) => progress.watchStatusOf(slug)

    /** "± 179": runtimes are never exact, so hours are always an approximation. */
    function hours(titles: readonly McuTitle[]): string {
        return approxHoursLabel(runtimeTotal(titles))
    }

    function phaseTitles(n: number): McuTitle[] {
        return modeTitles.value.filter(title => phaseNumber(title.phase) === n)
    }

    /** Phases that are completely watched, in order. */
    const completedPhases = computed(() => MAIN_PHASES
        .map(label => phaseNumber(label) ?? 0)
        .filter((n) => {
            const titles = phaseTitles(n)
            return titles.length > 0 && titles.every(title => isWatched(title.slug) === 'watched')
        }))

    function recentWatched(): McuTitle[] {
        return Object.entries(progress.entries)
            .filter(([, entry]) => entry.status === 'watched')
            .sort(([, a], [, b]) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
            .map(([slug]) => catalog.title(slug))
            .filter((title): title is McuTitle => !!title)
    }

    function content(milestone: ShareMilestone): ShareCardContent {
        const base = { byline: byline.value }
        switch (milestone.kind) {
            case 'phase': {
                const titles = phaseTitles(milestone.n)
                const posters = selectShareTitles(titles, isWatched)
                const parts = [t('share.phase.titles', { n: titles.length }, titles.length), t('share.hours', { n: hours(titles) })]
                const badgeCode = PHASE_BADGE[milestone.n]
                const badge = badgeCode ? badges.find(badgeCode) : null
                if (badge?.earned) parts.push(t('share.phase.badge', { name: badges.name(badge.code) }))
                return {
                    ...base,
                    headline: t('share.phase.headline', { n: milestone.n }),
                    subline: parts.join(' · '),
                    posterUrls: posters.map(title => title.poster_url!),
                    fileName: `loregeek-phase-${milestone.n}`,
                    shareTitle: t('share.phase.headline', { n: milestone.n }),
                }
            }
            case 'badge': {
                const view = badges.find(milestone.code)
                const own = view ? badges.watchedTitles(view).map(slug => catalog.title(slug)).filter((title): title is McuTitle => !!title) : []
                const posters = selectShareTitles(own.length > 0 ? own : recentWatched(), isWatched)
                const name = badges.name(milestone.code)
                return {
                    ...base,
                    headline: name,
                    subline: t('badges.celebrate.meta', { xp: XP_VALUES.badge }),
                    posterUrls: posters.map(title => title.poster_url!),
                    fileName: `loregeek-badge-${milestone.code}`,
                    shareTitle: name,
                }
            }
            case 'journey': {
                const main = catalog.forMode(JOURNEY_MODE)
                const posters = selectShareTitles(recentWatched(), isWatched)
                return {
                    ...base,
                    headline: t('share.journey.headline'),
                    subline: [t('share.journey.titles', { n: main.length }, main.length), t('share.hours', { n: hours(main) })].join(' · '),
                    posterUrls: posters.map(title => title.poster_url!),
                    fileName: 'loregeek-journey',
                    shareTitle: t('share.journey.headline'),
                }
            }
            case 'progress': {
                const watched = modeTitles.value.filter(title => isWatched(title.slug) === 'watched')
                const posters = selectShareTitles(recentWatched(), isWatched, MAX_SHARE_POSTERS)
                return {
                    ...base,
                    headline: t('share.progress.headline'),
                    subline: [t('share.progress.count', { watched: watched.length, total: modeTitles.value.length }), t('share.hours', { n: hours(watched) })].join(' · '),
                    posterUrls: posters.map(title => title.poster_url!),
                    fileName: 'loregeek-progress',
                    shareTitle: t('share.progress.headline'),
                }
            }
        }
    }

    const journeyComplete = computed(() => isJourneyComplete(catalog.titles, progress.statusMap))

    return { content, completedPhases, journeyComplete }
}
