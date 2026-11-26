import type { PublicReviewer } from '#shared/reviews'

/** What a review card shows (a public review, or the own review before approval). */
export interface ReviewCardItem {
    id: number
    body: string
    created_at: string
    rating: number | null
    contains_spoilers: boolean
    reviewer: PublicReviewer
}

/** The write-review form: stars, text and the author's spoiler switch. */
export interface ReviewDraft {
    body: string
    rating: number | null
    containsSpoilers: boolean
}
