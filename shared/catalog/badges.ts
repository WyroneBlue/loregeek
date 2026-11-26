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
