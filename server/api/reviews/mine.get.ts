import { MY_REVIEW_COLUMNS, type MyReview } from '../../../shared/reviews'
import { serverFailure } from '../../utils/errors'

/**
 * GET /api/reviews/mine?title_id= (or ?slug=): the signed-in user's own review
 * of one title, any status, or null. Clients have no direct access to the
 * reviews table (it holds user_id, moderation and report_count), so the own
 * review is read here with the service role, filtered by the verified user.
 */
export default defineEventHandler(async (event): Promise<{ review: MyReview | null }> => {
    const user = await requireUser(event)
    const db = adminClient()
    const titleId = await resolveTitleId(db, getQuery(event))

    const { data, error } = await db
        .from('reviews')
        .select(MY_REVIEW_COLUMNS)
        .eq('user_id', user.id)
        .eq('title_id', titleId)
        .maybeSingle()
    if (error) throw serverFailure('reviews.mine', error)
    setHeader(event, 'Cache-Control', 'no-store')
    return { review: (data as MyReview | null) ?? null }
})
