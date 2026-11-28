import { isPublicReviewList, type MyReview, type PublicReviewList } from '#shared/reviews'

export type { MyReview } from '#shared/reviews'

export type ReviewSubmitStatus = 'approved' | 'rejected' | 'flagged' | 'pending'

/**
 * Reviews of one title, all through the server (clients have no access to the
 * reviews table): GET /api/reviews (approved only, reviewer fields limited,
 * rating stats included), POST /api/reviews (rate limit + moderation + spoiler
 * estimate), GET /api/reviews/mine and DELETE /api/reviews/:id for the own
 * review, POST /api/reviews/:id/report.
 */
export function useReviews() {
    const user = useSupabaseUser()
    const { api } = useApi()

    /** Throws on a body without the list shape, so the reviews block shows its error state. */
    async function getReviews(slug: string): Promise<PublicReviewList> {
        const list = await api<unknown>('/api/reviews', { query: { slug }, auth: 'none' })
        if (!isPublicReviewList(list)) throw new Error('Malformed review list')
        return list
    }

    async function getMyReview(titleId: number): Promise<MyReview | null> {
        if (!user.value) return null
        const { review } = await api<{ review: MyReview | null }>('/api/reviews/mine', { query: { title_id: titleId }, auth: 'required' })
        return review
    }

    async function submitReview(input: { slug: string, body: string, locale: string, containsSpoilers: boolean }): Promise<{ review: MyReview, status: ReviewSubmitStatus }> {
        return api<{ review: MyReview, status: ReviewSubmitStatus }>('/api/reviews', {
            method: 'POST',
            auth: 'required',
            body: { slug: input.slug, body: input.body, locale: input.locale, contains_spoilers: input.containsSpoilers },
        })
    }

    async function reportReview(id: number): Promise<{ reported: boolean }> {
        return api<{ reported: boolean }>(`/api/reviews/${id}/report`, {
            method: 'POST',
            auth: 'required',
            body: { reason: null },
        })
    }

    async function deleteMyReview(id: number): Promise<void> {
        if (!user.value) return
        await api<null>(`/api/reviews/${id}`, { method: 'DELETE', auth: 'required' })
    }

    return { getReviews, getMyReview, submitReview, reportReview, deleteMyReview }
}
