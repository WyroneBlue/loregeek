/**
 * POST /api/badges/evaluate: awards the badges the signed-in user has earned.
 *
 * The rules are the same as on the client (shared/catalog/badges.ts) but are
 * evaluated here against the database: watched progress, recap_reads and
 * easter_egg_discoveries, with the rule JSON from the `badges` table. Missing
 * badges are inserted into user_badges with the service role (clients cannot
 * insert there); ON CONFLICT DO NOTHING keeps it idempotent, so the
 * trg_user_badges_xp trigger (200 XP + badge notification) runs once per badge.
 *
 * Response: { awarded: string[] (new codes), earned: { code, awardedAt }[] }.
 */
import { badgeRuleSchema } from '#shared/schemas'
import { missingBadgeCodes, type BadgeContext } from '#shared/catalog'
import type { Badge } from '#shared/schemas'

interface BadgeRow {
    id: number
    code: string
    rule: unknown
    category: string
    sort_order: number | null
    name: string
    description: string | null
    icon: string | null
    xp: number | null
}

function fail(message: string): never {
    throw createError({ statusCode: 500, message })
}

export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const db = adminClient()

    const [badgeRes, progressRes, recapRes, eggRes, heldRes] = await Promise.all([
        db.from('badges').select('id, code, rule, category, sort_order, name, description, icon, xp'),
        db.from('progress').select('titles!inner(slug)').eq('user_id', user.id).eq('status', 'watched'),
        db.from('recap_reads').select('titles!inner(slug)').eq('user_id', user.id),
        db.from('easter_egg_discoveries').select('code').eq('user_id', user.id),
        db.from('user_badges').select('badge_id, awarded_at').eq('user_id', user.id),
    ])
    if (badgeRes.error || progressRes.error || recapRes.error || eggRes.error || heldRes.error) fail('Could not read badges')

    const slugOf = (row: { titles: unknown }): string | null => {
        const title = Array.isArray(row.titles) ? row.titles[0] : row.titles
        return title && typeof (title as { slug?: unknown }).slug === 'string' ? (title as { slug: string }).slug : null
    }

    // Only rows whose rule JSON is valid take part; a broken rule never awards.
    const rows = (badgeRes.data ?? []) as BadgeRow[]
    const badges: Array<Badge & { id: number }> = []
    for (const row of rows) {
        const rule = badgeRuleSchema.safeParse(row.rule)
        if (!rule.success) continue
        badges.push({
            id: row.id,
            code: row.code,
            name: row.name,
            description: row.description ?? row.name,
            icon: row.icon ?? 'play',
            category: row.category === 'artifact' ? 'artifact' : 'milestone',
            xp: row.xp ?? 200,
            rule: rule.data,
            sort_order: row.sort_order ?? 1,
        })
    }

    const context: BadgeContext = {
        watched: new Set((progressRes.data ?? []).map(slugOf).filter((slug): slug is string => !!slug)),
        recapsRead: new Set((recapRes.data ?? []).map(slugOf).filter((slug): slug is string => !!slug)),
        easterEggsFound: new Set((eggRes.data ?? []).map(row => row.code as string)),
    }

    const codeById = new Map(badges.map(badge => [badge.id, badge.code]))
    const held = new Map<string, string>()
    for (const row of heldRes.data ?? []) {
        const code = codeById.get(row.badge_id as number)
        if (code) held.set(code, (row.awarded_at as string | null) ?? new Date().toISOString())
    }

    const missing = missingBadgeCodes(badges, context, new Set(held.keys()))
    const awarded: string[] = []
    if (missing.length > 0) {
        const idByCode = new Map(badges.map(badge => [badge.code, badge.id]))
        const { data, error } = await db
            .from('user_badges')
            .upsert(missing.map(code => ({ user_id: user.id, badge_id: idByCode.get(code)! })), { onConflict: 'user_id,badge_id', ignoreDuplicates: true })
            .select('badge_id, awarded_at')
        if (error) fail('Could not award badges')
        for (const row of data ?? []) {
            const code = codeById.get(row.badge_id as number)
            if (!code) continue
            awarded.push(code)
            held.set(code, (row.awarded_at as string | null) ?? new Date().toISOString())
        }
    }

    return {
        awarded,
        earned: [...held].map(([code, awardedAt]) => ({ code, awardedAt })),
    }
})
