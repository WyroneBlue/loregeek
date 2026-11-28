/**
 * Public review shape returned by GET /api/reviews. Reviewer fields are
 * limited to display_name, username and avatar_url (build plan 8.5); no user
 * ids leave the server.
 */
export interface PublicReviewer {
    display_name: string | null
    username: string | null
    /** TMDB poster path (shared/account.ts). */
    avatar_url: string | null
}

export interface PublicReview {
    id: number
    title_id: number
    body: string
    locale: string
    created_at: string
    updated_at: string
    contains_spoilers: boolean
    /** The reviewer's own star rating of this title, if any. */
    rating: number | null
    reviewer: PublicReviewer
}

export interface RatingStats {
    avg: number
    count: number
}

export interface PublicReviewList {
    title_id: number
    reviews: PublicReview[]
    /** All approved reviews of the title (the list holds at most 50). */
    total: number
    /** From the title_rating_stats view; null without ratings. */
    stats: RatingStats | null
}

/**
 * True when a GET /api/reviews body has the list shape. A static host or CDN
 * can answer 200 with the SPA fallback HTML; that must become the reviews
 * error state, not a crash in the reviews block.
 */
export function isPublicReviewList(value: unknown): value is PublicReviewList {
    if (typeof value !== 'object' || value === null) return false
    const list = value as Record<string, unknown>
    if (typeof list.title_id !== 'number' || !Array.isArray(list.reviews) || typeof list.total !== 'number') return false
    if (list.stats === null) return true
    if (typeof list.stats !== 'object') return false
    const stats = list.stats as Record<string, unknown>
    return typeof stats.avg === 'number' && typeof stats.count === 'number'
}

/** Review body limits (also enforced by the reviews table check). */
export const REVIEW_MIN_LENGTH = 10
export const REVIEW_MAX_LENGTH = 2000

/** The signed-in user's own review (any status), from GET /api/reviews/mine. */
export interface MyReview {
    id: number
    title_id: number
    body: string
    status: string
    contains_spoilers: boolean
    created_at: string
    updated_at: string
}

/** Explicit columns of the own review; never user_id, moderation or report_count. */
export const MY_REVIEW_COLUMNS = 'id, title_id, body, status, contains_spoilers, created_at, updated_at'
