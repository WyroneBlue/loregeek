import type { PublicReviewer } from '../../shared/reviews'
import { serverFailure } from './errors'

/** Picks only the allowed reviewer fields from an embedded profiles row. */
export function reviewerFromProfile(profile: unknown): PublicReviewer {
    const row = (Array.isArray(profile) ? profile[0] : profile) as Partial<Record<string, unknown>> | null | undefined
    const text = (value: unknown) => (typeof value === 'string' && value.length > 0 ? value : null)
    return {
        display_name: text(row?.display_name),
        username: text(row?.username),
        avatar_url: text(row?.avatar_url),
    }
}

type AdminDb = ReturnType<typeof adminClient>

/** Title id from `?slug=` or `?title_id=`; 400 when invalid, 404 when unknown. */
export async function resolveTitleId(db: AdminDb, query: Record<string, unknown>): Promise<number> {
    if (typeof query.slug === 'string' && query.slug.length > 0) {
        if (!/^[a-z0-9-]{1,120}$/.test(query.slug)) throw createError({ statusCode: 400, message: 'Invalid slug' })
        const { data, error } = await db.from('titles').select('id').eq('slug', query.slug).maybeSingle()
        if (error) throw serverFailure('reviews.resolveTitleId', error)
        if (!data) throw createError({ statusCode: 404, message: 'Title not found' })
        return data.id
    }
    const titleId = Number(query.title_id)
    if (!Number.isInteger(titleId) || titleId <= 0) throw createError({ statusCode: 400, message: 'Invalid title_id' })
    return titleId
}
