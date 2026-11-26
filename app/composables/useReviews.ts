import type { PublicReviewList } from '#shared/reviews'
import type { Database } from '~~/types/supabase'

/** The signed-in user's own review (any status), explicit columns only. */
export interface MyReview {
    id: number
    title_id: number
    body: string
    status: string
    contains_spoilers: boolean
    created_at: string
    updated_at: string
}

export type ReviewSubmitStatus = 'approved' | 'rejected' | 'flagged' | 'pending'

const MY_REVIEW_COLUMNS = 'id, title_id, body, status, contains_spoilers, created_at, updated_at'

/**
 * Reviews of one title. Reading goes through GET /api/reviews (approved only,
 * reviewer fields limited, rating stats included); writing through
 * POST /api/reviews (rate limit + moderation + spoiler estimate). The own
 * review is read and deleted directly under RLS (own rows).
 */
export function useReviews() {
    const client = useSupabaseClient<Database>()
    const user = useSupabaseUser()
    const { api } = useApi()

    async function getReviews(slug: string): Promise<PublicReviewList> {
        return api<PublicReviewList>('/api/reviews', { query: { slug }, auth: 'none' })
    }

    async function getMyReview(titleId: number): Promise<MyReview | null> {
        if (!user.value) return null
        const { data, error } = await client
            .from('reviews')
            .select(MY_REVIEW_COLUMNS)
            .eq('user_id', user.value.id)
            .eq('title_id', titleId)
            .maybeSingle()
        if (error) throw error
        return data
    }

    async function submitReview(input: { slug: string, body: string, locale: string, containsSpoilers: boolean }): Promise<{ review: MyReview, status: ReviewSubmitStatus }> {
        return api<{ review: MyReview, status: ReviewSubmitStatus }>('/api/reviews', {
            method: 'POST',
            auth: 'required',
            body: { slug: input.slug, body: input.body, locale: input.locale, contains_spoilers: input.containsSpoilers },
        })
    }

    async function reportReview(id: number): Promise<{ report_count: number, status: string }> {
        return api<{ report_count: number, status: string }>(`/api/reviews/${id}/report`, {
            method: 'POST',
            auth: 'required',
            body: { reason: null },
        })
    }

    async function deleteMyReview(id: number): Promise<void> {
        if (!user.value) return
        const { error } = await client
            .from('reviews')
            .delete()
            .eq('id', id)
            .eq('user_id', user.value.id)
        if (error) throw error
    }

    return { getReviews, getMyReview, submitReview, reportReview, deleteMyReview }
}
