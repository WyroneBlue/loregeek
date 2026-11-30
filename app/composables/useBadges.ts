/**
 * Read-only view model for badges (dcwhr / OO3KV / kEP3S, profile preview).
 *
 * Progress comes from the same rules the server uses to award
 * (shared/catalog/badges.ts) and never depends on the experience mode. A
 * badge counts as earned once the server awarded it (user_badges, with its
 * date) or, before the server answered or for guests, once its rule is met.
 * Nothing here writes: awarding is server-side (POST /api/badges/evaluate).
 */
import {
    BADGES_WITH_PUBLIC_SET,
    badgeCopyValues,
    nextBadgeSlug,
    orderIndex,
    watchedForRule,
    type BadgeEvaluation,
} from '#shared/catalog'
import type { Badge, BadgeCategory } from '#shared/schemas'
import { Lock } from 'lucide-vue-next'
import { badgeIcon } from '~/utils/badgeIcons'

export interface BadgeView extends BadgeEvaluation {
    code: string
    category: BadgeCategory
    /** Awarded by the server (user_badges.awarded_at); null when not (yet) awarded. */
    awardedAt: string | null
}

/** Badges whose progress line names its set (dcwhr): "3 van 6 · Fase 1", "0 van 4 Thor". */
const NAMED_PROGRESS = new Set(['caps_shield', 'mjolnir'])

export function useBadges() {
    const store = useBadgesStore()
    const progress = useProgressStore()
    const catalog = useCatalogStore()
    const { t } = useI18n()
    const { formatDate } = useFormat()

    const watched = computed(() => {
        const set = new Set<string>()
        for (const [slug, status] of progress.statusMap) if (status === 'watched') set.add(slug)
        return set
    })
    const skipped = computed(() => {
        const set = new Set<string>()
        for (const [slug, status] of progress.statusMap) if (status === 'skipped') set.add(slug)
        return set
    })

    const views = computed<BadgeView[]>(() => store.evaluations(watched.value).map((evaluation) => {
        const awardedAt = store.earned[evaluation.badge.code] ?? null
        return {
            ...evaluation,
            code: evaluation.badge.code,
            category: evaluation.badge.category,
            awardedAt,
            earned: awardedAt !== null || evaluation.earned,
            done: awardedAt !== null ? evaluation.total : evaluation.done,
        }
    }))

    const artifacts = computed(() => views.value.filter(view => view.category === 'artifact'))
    const milestones = computed(() => views.value.filter(view => view.category === 'milestone'))
    const earnedCount = computed(() => views.value.filter(view => view.earned).length)

    /** A badge for an easter egg stays a secret (name and icon) until it is earned. */
    function isSecret(code: string): boolean {
        return views.value.some(view => view.code === code && view.badge.rule.type === 'easter_egg' && !view.earned)
    }

    function name(code: string): string {
        return isSecret(code) ? t('extras.setHidden') : t(`badgeNames.${code}`)
    }

    /** Grid caption: the earned date ("24 nov"), "Verdiend", or progress. */
    function sub(view: BadgeView): string {
        if (view.earned) return view.awardedAt ? formatDate(view.awardedAt, { day: 'numeric', month: 'short' }) : t('badges.earned')
        const values = { done: view.done, total: view.total }
        if (NAMED_PROGRESS.has(view.code)) return t(`badges.progressNamed.${view.code}`, values)
        if (view.badge.rule.type === 'universe_count') return t('badges.progressUniverses', values)
        if (view.badge.rule.type === 'recap_read_all') return t('badges.progressRecaps', values)
        return t('badges.progress', values)
    }

    /** {total} / {part} for the copy, from the badge's own rule (never hardcoded in the locales). */
    function copyValues(code: string): { total: number, part: number } {
        const view = views.value.find(entry => entry.code === code)
        return view ? badgeCopyValues(view.badge.rule) : { total: 0, part: 0 }
    }

    /** Spoiler-safe "how to earn" line (never names a title beyond the public set). */
    function howTo(code: string): string {
        return t(`badges.howTo.${code}`, copyValues(code))
    }

    /** Past-tense line for an earned badge ("Je keek alle 6 titels uit Fase 1."). */
    function earnedLine(code: string): string {
        return t(`badges.done.${code}`, copyValues(code))
    }

    const releaseOrder = computed(() => orderIndex(catalog.titles, 'release'))

    /** The next title to watch, only where the badge's set is public; else null. */
    function next(view: BadgeView): string | null {
        if (view.earned) return null
        return nextBadgeSlug(view.badge, { ...store.context(watched.value), skipped: skipped.value }, releaseOrder.value)
    }

    /** Watched titles that counted toward a short public set (never unwatched ones). */
    function watchedTitles(view: BadgeView): string[] {
        const rule = view.badge.rule
        if (rule.type !== 'watch_all' || rule.slugs.length > 6 || !BADGES_WITH_PUBLIC_SET.has(view.code)) return []
        return watchedForRule(rule, watched.value)
    }

    function icon(badge: Badge) {
        return isSecret(badge.code) ? Lock : badgeIcon(badge.icon)
    }

    function find(code: string | null): BadgeView | null {
        return code ? views.value.find(view => view.code === code) ?? null : null
    }

    return { views, artifacts, milestones, earnedCount, name, sub, howTo, earnedLine, next, watchedTitles, icon, find, isGuest: computed(() => store.isGuest) }
}
