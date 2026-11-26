import { resolveContainsSpoilers } from '../../../shared/catalog/spoilers'
import { REVIEW_MAX_LENGTH, REVIEW_MIN_LENGTH } from '../../../shared/reviews'
import { codedError, serverFailure } from '../../utils/errors'

/** Max review submissions per user per hour (append-only review_submissions log). */
const SUBMISSIONS_PER_HOUR = 3

export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const db = adminClient()

    const body = await readBody<{ title_id?: number, slug?: string, body?: string, locale?: string, contains_spoilers?: unknown }>(event)

    const text = typeof body?.body === 'string' ? body.body.trim() : ''
    const locale = typeof body?.locale === 'string' && /^[a-z]{2}$/.test(body.locale) ? body.locale : 'en'
    const markedByAuthor = body?.contains_spoilers === true

    if (text.length < REVIEW_MIN_LENGTH || text.length > REVIEW_MAX_LENGTH) {
        throw createError({ statusCode: 400, message: 'Review must be between 10 and 2000 characters' })
    }

    const titleId = await resolveTitleId(db, { slug: body?.slug, title_id: body?.title_id })
    const { data: title, error: titleError } = await db.from('titles').select('id, title').eq('id', titleId).maybeSingle()
    if (titleError) throw serverFailure('reviews.post title', titleError)
    if (!title) throw createError({ statusCode: 404, message: 'Title not found' })

    // Only watched titles can be reviewed (checked with the service role against the verified user).
    const { data: watchedRow, error: watchedError } = await db
        .from('progress')
        .select('title_id')
        .eq('user_id', user.id)
        .eq('title_id', titleId)
        .eq('status', 'watched')
        .maybeSingle()
    if (watchedError) throw serverFailure('reviews.post progress', watchedError)
    if (!watchedRow) throw createError({ statusCode: 403, message: 'Mark this title as watched to review it' })

    // Rate limit: counted from the append-only review_submissions log, so
    // deleting your own review does not reset it. fn_claim_review_submission
    // counts and logs in one call under a per-user lock, so parallel posts
    // cannot all pass the same count. Every attempt that reaches moderation
    // (one AI call) is logged first.
    const { data: claimed, error: claimError } = await db.rpc('fn_claim_review_submission', {
        p_user_id: user.id,
        p_title_id: titleId,
        p_limit: SUBMISSIONS_PER_HOUR,
    })
    if (claimError) throw serverFailure('reviews.post claim', claimError)
    if (claimed !== true) throw codedError(429, 'review_rate_limited', 'Too many reviews, try again later')

    const moderation = await moderateReview(text, locale, { titleName: title.title })
    const containsSpoilers = resolveContainsSpoilers(markedByAuthor, moderation.spoilerEstimate)

    const { data: review, error } = await db
        .from('reviews')
        .upsert({
            user_id: user.id,
            title_id: titleId,
            body: text,
            locale,
            status: moderation.status,
            contains_spoilers: containsSpoilers,
            moderation: {
                source: moderation.source,
                reason: moderation.reason,
                spoilers_marked_by_author: markedByAuthor,
                spoiler_estimate: moderation.spoilerEstimate,
                moderated_at: new Date().toISOString(),
            },
        }, { onConflict: 'user_id,title_id' })
        .select('id, title_id, body, locale, status, contains_spoilers, created_at, updated_at')
        .single()

    if (error) throw serverFailure('reviews.post upsert', error)

    // Award XP once per (user, title) for an approved review; the dedupe key makes
    // repeats a no-op and the xp_events trigger recalculates the total.
    if (moderation.status === 'approved') {
        const { error: xpError } = await db.from('xp_events').upsert({
            user_id: user.id,
            title_id: titleId,
            event_type: 'review',
            xp_delta: 50,
            dedupe_key: `review:${titleId}`,
            metadata_json: { review_id: review.id },
        }, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true })
        if (xpError) console.error(`Review XP failed for review ${review.id}: ${xpError.message}`)
    }

    return { review, status: moderation.status }
})
