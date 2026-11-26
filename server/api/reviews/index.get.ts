import type { PublicReviewList } from '../../../shared/reviews'
import { serverFailure } from '../../utils/errors'
import { reviewerFromProfile } from '../../utils/reviews'

/**
 * Approved reviews of one title (public). Reviewer fields are limited to
 * display_name, username and avatar_url (build plan 8.5); no user ids leave
 * the server. The reviewer's own star rating comes from `ratings` through the
 * service role, because ratings rows are own-only for clients. The rating
 * aggregate comes from the title_rating_stats definer view (average and count
 * only). Takes `slug` (guests have no slug -> id map) or `title_id`.
 */
export default defineEventHandler(async (event): Promise<PublicReviewList> => {
    const query = getQuery(event)
    const db = adminClient()
    const titleId = await resolveTitleId(db, query)

    const { data, error, count } = await db
        .from('reviews')
        .select('id, user_id, title_id, body, locale, created_at, updated_at, contains_spoilers, profiles(display_name, username, avatar_url)', { count: 'exact' })
        .eq('title_id', titleId)
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(50)

    if (error) throw serverFailure('reviews.list', error)
    const rows = data ?? []

    const userIds = [...new Set(rows.map(row => row.user_id))]
    const ratingByUser = new Map<string, number>()
    if (userIds.length > 0) {
        const { data: ratings, error: ratingsError } = await db
            .from('ratings')
            .select('user_id, rating')
            .eq('title_id', titleId)
            .in('user_id', userIds)
        if (ratingsError) throw serverFailure('reviews.list ratings', ratingsError)
        for (const row of ratings ?? []) ratingByUser.set(row.user_id, row.rating)
    }

    const reviews = rows.map(row => ({
        id: row.id,
        title_id: row.title_id,
        body: row.body,
        locale: row.locale,
        created_at: row.created_at,
        updated_at: row.updated_at,
        contains_spoilers: row.contains_spoilers,
        rating: ratingByUser.get(row.user_id) ?? null,
        reviewer: reviewerFromProfile(row.profiles),
    }))
    const { data: stats, error: statsError } = await db
        .from('title_rating_stats')
        .select('avg_rating, rating_count')
        .eq('title_id', titleId)
        .maybeSingle()
    if (statsError) throw serverFailure('reviews.list stats', statsError)

    return {
        title_id: titleId,
        reviews,
        total: count ?? reviews.length,
        stats: stats && Number(stats.rating_count) > 0 ? { avg: Number(stats.avg_rating), count: Number(stats.rating_count) } : null,
    }
})
