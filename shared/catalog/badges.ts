import type { Badge, BadgeRule } from '../schemas/badge'

/** Everything a badge rule can look at. Badges never depend on the experience mode. */
export interface BadgeContext {
    watched: ReadonlySet<string>
    recapsRead: ReadonlySet<string>
    easterEggsFound: ReadonlySet<string>
}

export interface RuleProgress {
    done: number
    total: number
    earned: boolean
}

function countIn(slugs: readonly string[], set: ReadonlySet<string>): number {
    return slugs.reduce((n, slug) => (set.has(slug) ? n + 1 : n), 0)
}

function progress(done: number, total: number): RuleProgress {
    return { done: Math.min(done, total), total, earned: done >= total }
}

export function evaluateRule(rule: BadgeRule, context: BadgeContext): RuleProgress {
    switch (rule.type) {
        case 'watch_all':
            return progress(countIn(rule.slugs, context.watched), rule.slugs.length)
        case 'watch_count':
            return progress(countIn(rule.slugs, context.watched), rule.count)
        case 'watch_any':
            return progress(context.watched.size, rule.count)
        case 'universe_count': {
            const reached = Object.values(rule.universes).filter(slugs => countIn(slugs, context.watched) > 0).length
            return progress(reached, rule.count)
        }
        case 'recap_read_all':
            return progress(countIn(rule.slugs, context.recapsRead), rule.slugs.length)
        case 'easter_egg':
            return progress(context.easterEggsFound.has(rule.code) ? 1 : 0, 1)
    }
}

/**
 * Numbers for the badge copy ("Kijk alle {total} Thor-films", "Kijk {part} van
 * de {total} titels"), read from the rule itself so an admin rule change can
 * never make the text lie. total: size of the set (or the count when there is
 * no set); part: how many of it are needed.
 */
export function badgeCopyValues(rule: BadgeRule): { total: number, part: number } {
    switch (rule.type) {
        case 'watch_all':
        case 'recap_read_all':
            return { total: rule.slugs.length, part: rule.slugs.length }
        case 'watch_count':
            return { total: rule.slugs.length, part: rule.count }
        case 'watch_any':
        case 'universe_count':
            return { total: rule.count, part: rule.count }
        case 'easter_egg':
            return { total: 1, part: 1 }
    }
}

export interface BadgeEvaluation extends RuleProgress {
    badge: Badge
}

/** Evaluates every badge, sorted by sort_order. */
export function evaluateBadges(badges: readonly Badge[], context: BadgeContext): BadgeEvaluation[] {
    return [...badges]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map(badge => ({ badge, ...evaluateRule(badge.rule, context) }))
}

export function earnedBadgeCodes(badges: readonly Badge[], context: BadgeContext): string[] {
    return evaluateBadges(badges, context).filter(e => e.earned).map(e => e.badge.code)
}

/** Badges that are earned but not held yet: what the server awards. */
export function missingBadgeCodes(badges: readonly Badge[], context: BadgeContext, held: ReadonlySet<string>): string[] {
    return earnedBadgeCodes(badges, context).filter(code => !held.has(code))
}

/**
 * Badges whose public "how to earn" text already names the set of titles
 * (Phase 1, the Thor films, ...): the badge sheet may name the next title.
 * For the others (Darkhold, Tesseract, Infinity Gauntlet) the list itself
 * would reveal where an object turns up, so the sheet only names titles the
 * user has already watched, plus counts.
 */
export const BADGES_WITH_PUBLIC_SET: ReadonlySet<string> = new Set([
    'caps_shield',
    'mjolnir',
    'eye_of_agamotto',
    'web_shooters',
    'heart_shaped_herb',
    'pym_particles',
    'ten_rings',
    'infinity_saga',
    'half_way',
    'completionist',
])

/** Watched titles that count toward a watch rule (for the badge sheet; never unwatched ones). */
export function watchedForRule(rule: BadgeRule, watched: ReadonlySet<string>): string[] {
    if (rule.type === 'watch_all' || rule.type === 'watch_count') return rule.slugs.filter(slug => watched.has(slug))
    return []
}

/**
 * The next title to watch for a badge, in the given order (release order of
 * the catalogue), or null. Only for badges in BADGES_WITH_PUBLIC_SET and
 * titles that are not watched or skipped.
 */
export function nextBadgeSlug(
    badge: Badge,
    context: BadgeContext & { skipped?: ReadonlySet<string> },
    order: ReadonlyMap<string, number>,
): string | null {
    if (!BADGES_WITH_PUBLIC_SET.has(badge.code)) return null
    const rule = badge.rule
    if (rule.type !== 'watch_all' && rule.type !== 'watch_count') return null
    if (evaluateRule(rule, context).earned) return null
    const open = rule.slugs
        .filter(slug => !context.watched.has(slug) && !context.skipped?.has(slug) && order.has(slug))
        .sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
    return open[0] ?? null
}
