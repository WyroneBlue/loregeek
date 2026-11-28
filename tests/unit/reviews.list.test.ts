/**
 * GET /api/reviews body guard: a static host or CDN can answer 200 with the SPA
 * fallback HTML. useReviews().getReviews throws on anything without the list
 * shape, so the reviews block shows its error state instead of crashing.
 */
import { describe, expect, it } from 'vitest'
import { isPublicReviewList } from '#shared/reviews'

const valid = { title_id: 1, reviews: [], total: 0, stats: null }

describe('review list guard', () => {
    it('accepts the list shape, with or without rating stats', () => {
        expect(isPublicReviewList(valid)).toBe(true)
        expect(isPublicReviewList({ ...valid, stats: { avg: 4.2, count: 3 } })).toBe(true)
    })

    it('refuses the SPA fallback HTML and other malformed bodies', () => {
        expect(isPublicReviewList('<!DOCTYPE html><html></html>')).toBe(false)
        expect(isPublicReviewList(null)).toBe(false)
        expect(isPublicReviewList({})).toBe(false)
        expect(isPublicReviewList({ ...valid, reviews: undefined })).toBe(false)
        expect(isPublicReviewList({ ...valid, total: '3' })).toBe(false)
        expect(isPublicReviewList({ ...valid, stats: { avg: null, count: 0 } })).toBe(false)
    })
})
