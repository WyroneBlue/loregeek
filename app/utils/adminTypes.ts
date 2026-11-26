/**
 * Row shapes returned by the admin API (server/admin/resources.ts). Types
 * only. Quiz rows use `answer_index` (the API's name for the answer column).
 */
import type { EditorialWarning } from '#shared/schemas'

export interface AdminWriteResponse<T> {
    data: T
    warnings: EditorialWarning[]
}

export interface AdminTitleRow {
    id: number
    franchise_id: number
    tmdb_id: number | null
    type: string
    title: string
    slug: string
    release_date: string | null
    release_status: string
    chronology_index: number | null
    story_year: string | null
    story_order: number | null
    phase: string | null
    saga: string | null
    universe_code: string | null
    series_key: string | null
    season_number: number | null
    poster_url: string | null
    backdrop_url: string | null
    trailer_url: string | null
    streaming_url: string | null
    streaming_platform: string | null
    overview: string | null
    runtime_minutes: number | null
    canon_level: string
    mcu_relevance_score: number | null
    retcon_notes: string | null
}

export interface AdminReviewRow {
    id: number
    user_id: string
    title_id: number
    body: string
    locale: string
    status: 'pending' | 'approved' | 'rejected' | 'flagged'
    contains_spoilers: boolean
    moderation: { source?: string, reason?: string } | null
    report_count: number
    created_at: string
    titles: { title: string } | null
    profiles: { username: string | null, display_name: string | null } | null
}

export interface AdminQuizRow {
    id: number
    title_id: number
    question: string
    options: string[]
    difficulty: string
    answer_index: number
    titles: { title: string } | null
}

export interface AdminSummaryRow {
    id: number
    title_id: number
    status: 'draft' | 'published'
    summary_text: string | null
    prerequisite_title_ids: number[] | null
    key_characters: string[] | null
    key_events: string[] | null
    spoiler_level: 'safe' | 'mild' | 'heavy'
    updated_at: string
    titles: { title: string } | null
}

export interface AdminBadgeRow {
    id: number
    code: string
    name: string
    description: string | null
    icon: string | null
    category: string
    rule: unknown
    sort_order: number | null
    xp: number
}

export interface AdminProviderRow {
    id: number
    code: string
    name: string
    base_url: string | null
    logo_url: string | null
    country_codes: string[]
    is_active: boolean
}

export interface AdminConfigRow {
    key: string
    value: unknown
    description: string | null
    updated_at: string | null
}
