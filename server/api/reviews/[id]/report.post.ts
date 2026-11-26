import { codedError, serverFailure } from '../../../utils/errors'

/** Reports per user per 24 hours (duplicates of an existing report do not count). */
const REPORTS_PER_DAY = 20

/** Reports at which an approved review is hidden for manual review. */
const FLAG_THRESHOLD = 3

/**
 * Reports a public (approved) review. The response says nothing about the
 * review's moderation state or report count.
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const db = adminClient()

    const id = Number(getRouterParam(event, 'id'))
    if (!Number.isInteger(id) || id <= 0) {
        throw createError({ statusCode: 400, message: 'Invalid review id' })
    }

    const body = await readBody<{ reason?: string }>(event).catch(() => ({} as { reason?: string }))
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : null

    const { data: review, error: reviewError } = await db
        .from('reviews')
        .select('id, status')
        .eq('id', id)
        .maybeSingle()

    if (reviewError) throw serverFailure('reviews.report read', reviewError)
    // Only public reviews can be reported; hidden ones look the same as missing ones.
    if (!review || review.status !== 'approved') {
        throw codedError(404, 'review_not_reportable', 'Review not found')
    }

    const { data: existing, error: existingError } = await db
        .from('review_reports')
        .select('id')
        .eq('review_id', id)
        .eq('user_id', user.id)
        .maybeSingle()
    if (existingError) throw serverFailure('reviews.report existing', existingError)
    // Reporting the same review again is a no-op that never counts against the cap.
    if (existing) return { reported: true }

    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const { count: recent, error: recentError } = await db
        .from('review_reports')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .gte('created_at', dayAgo)
    if (recentError) throw serverFailure('reviews.report cap', recentError)
    if ((recent ?? 0) >= REPORTS_PER_DAY) {
        throw codedError(429, 'report_limit_reached', 'Too many reports, try again later')
    }

    // Idempotent insert: unique(review_id, user_id) makes a racing duplicate a no-op.
    const { error: insertError } = await db
        .from('review_reports')
        .upsert({ review_id: id, user_id: user.id, reason }, {
            onConflict: 'review_id,user_id',
            ignoreDuplicates: true,
        })
    if (insertError) throw serverFailure('reviews.report insert', insertError)

    // Recount and persist
    const { count, error: countError } = await db
        .from('review_reports')
        .select('id', { count: 'exact', head: true })
        .eq('review_id', id)
    if (countError) throw serverFailure('reviews.report count', countError)
    const reportCount = count ?? 0

    const update: Record<string, unknown> = { report_count: reportCount }
    if (reportCount >= FLAG_THRESHOLD) update.status = 'flagged'

    // Only flips a review that is still approved (an admin may have acted meanwhile).
    const { error: updateError } = await db
        .from('reviews')
        .update(update)
        .eq('id', id)
        .eq('status', 'approved')
    if (updateError) throw serverFailure('reviews.report update', updateError)

    return { reported: true }
})
