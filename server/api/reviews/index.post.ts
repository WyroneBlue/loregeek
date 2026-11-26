export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const db = adminClient()

    const body = await readBody<{ title_id?: number, body?: string, locale?: string }>(event)

    const titleId = Number(body?.title_id)
    const text = typeof body?.body === 'string' ? body.body.trim() : ''
    const locale = typeof body?.locale === 'string' && /^[a-z]{2}$/.test(body.locale) ? body.locale : 'en'

    if (!Number.isInteger(titleId) || titleId <= 0) {
        throw createError({ statusCode: 400, message: 'Invalid title_id' })
    }
    if (text.length < 10 || text.length > 2000) {
        throw createError({ statusCode: 400, message: 'Review must be between 10 and 2000 characters' })
    }

    // Rate limit: max 3 submissions per user per hour, counted from the append-only
    // review_submissions log (deleting your own review does not reset it). Every
    // attempt that reaches moderation (one AI call) is logged first.
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const { count: recentCount, error: countError } = await db
        .from('review_submissions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .gte('created_at', oneHourAgo)

    if (countError) throw createError({ statusCode: 500, message: countError.message })
    if ((recentCount ?? 0) >= 3) {
        throw createError({ statusCode: 429, message: 'Too many reviews, try again later' })
    }

    const { error: logError } = await db.from('review_submissions').insert({ user_id: user.id, title_id: titleId })
    if (logError) throw createError({ statusCode: 500, message: logError.message })

    const moderation = await moderateReview(text, locale)

    const { data: review, error } = await db
        .from('reviews')
        .upsert({
            user_id: user.id,
            title_id: titleId,
            body: text,
            locale,
            status: moderation.status,
            moderation: {
                source: moderation.source,
                reason: moderation.reason,
                moderated_at: new Date().toISOString(),
            },
        }, { onConflict: 'user_id,title_id' })
        .select()
        .single()

    if (error) throw createError({ statusCode: 400, message: error.message })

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
