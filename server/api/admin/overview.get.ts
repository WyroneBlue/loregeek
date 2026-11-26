/**
 * Admin overview (v3Uh2X): what needs attention, the sidebar counts and the
 * latest audit log entries. Read-only, admin only.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { AdminOverview } from '../../../shared/schemas/admin'
import { dbError } from '../../utils/adminCrud'

// The service-role client is untyped here (see adminCrud.ts).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, 'public', any>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FilterBuilder = any

const RECENT_AUDIT_LIMIT = 8

async function count(db: Db, table: string, filter?: (builder: FilterBuilder) => FilterBuilder): Promise<number> {
    let builder: FilterBuilder = db.from(table).select('*', { count: 'exact', head: true })
    if (filter) builder = filter(builder)
    const { count: total, error } = await builder
    if (error) throw dbError(error)
    return total ?? 0
}

export default defineEventHandler(async (event): Promise<AdminOverview> => {
    await requireAdmin(event)
    const db = adminClient() as Db

    const [titles, reviews, recaps, quizQuestions, badges, providers, locationsWithoutSafeText, audit] = await Promise.all([
        db.from('titles').select('id, universe_code, poster_url'),
        db.from('reviews').select('id, status, report_count, moderation').in('status', ['pending', 'flagged']),
        db.from('context_summaries').select('title_id').eq('status', 'published').not('summary_text', 'is', null),
        count(db, 'quiz_questions'),
        count(db, 'badges'),
        count(db, 'ticket_providers'),
        count(db, 'locations', builder => builder.is('description_safe', null)),
        db.from('admin_audit_log')
            .select('id, entity, entity_id, action, summary, created_at, profiles(username, display_name)')
            .order('created_at', { ascending: false })
            .limit(RECENT_AUDIT_LIMIT),
    ])
    for (const result of [titles, reviews, recaps, audit]) {
        if (result.error) throw dbError(result.error)
    }

    const titleRows = (titles.data ?? []) as { id: number, universe_code: string | null, poster_url: string | null }[]
    const isMcu = (row: { universe_code: string | null }) => row.universe_code === null || row.universe_code === 'earth-616'
    const withoutPoster = titleRows.filter(row => !row.poster_url)
    const recapTitleIds = new Set(((recaps.data ?? []) as { title_id: number }[]).map(row => row.title_id))
    const mcuTitles = titleRows.filter(isMcu)

    const reviewRows = (reviews.data ?? []) as { status: string, report_count: number, moderation: { source?: string } | null }[]

    return {
        counts: {
            titles: titleRows.length,
            mcuTitles: mcuTitles.length,
            multiverseTitles: titleRows.length - mcuTitles.length,
            reviewsToCheck: reviewRows.length,
            quizQuestions,
            badges,
            providers,
        },
        attention: {
            reviewsFlaggedByAi: reviewRows.filter(row => row.status === 'flagged' && row.report_count === 0).length,
            reviewsReported: reviewRows.filter(row => row.report_count > 0).length,
            titlesWithoutPoster: withoutPoster.length,
            mcuTitlesWithoutPoster: withoutPoster.filter(isMcu).length,
            multiverseTitlesWithoutPoster: withoutPoster.filter(row => !isMcu(row)).length,
            mcuTitlesWithRecap: mcuTitles.filter(row => recapTitleIds.has(row.id)).length,
            mcuTitlesWithoutRecap: mcuTitles.filter(row => !recapTitleIds.has(row.id)).length,
            locationsWithoutSafeText,
        },
        recentChanges: ((audit.data ?? []) as unknown as Array<{
            id: number
            entity: string
            entity_id: string | null
            action: AdminOverview['recentChanges'][number]['action']
            summary: string | null
            created_at: string
            profiles: { username: string | null, display_name: string | null } | null
        }>).map(row => ({
            id: row.id,
            entity: row.entity,
            entityId: row.entity_id,
            action: row.action,
            summary: row.summary,
            createdAt: row.created_at,
            admin: row.profiles?.display_name ?? row.profiles?.username ?? null,
        })),
    }
})
