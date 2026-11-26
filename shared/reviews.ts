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

/** Review body limits (also enforced by the reviews table check). */
export const REVIEW_MIN_LENGTH = 10
export const REVIEW_MAX_LENGTH = 2000
