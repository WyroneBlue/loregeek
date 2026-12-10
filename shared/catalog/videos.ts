/**
 * Trailer rule (build note): from the TMDB videos endpoint only type Trailer
 * and Teaser are shown, never clips, featurettes or behind-the-scenes. Used by
 * the server route and again on the client as a guard.
 *
 * Since 2026-12-10 scene clips do appear, but only in the recap surfaces and
 * only curated from allowlisted official channels (shared/catalog/clips.ts);
 * the TMDB trailer feed itself still never shows clips.
 */
export const TRAILER_TYPES = ['Trailer', 'Teaser'] as const
export type TrailerType = (typeof TRAILER_TYPES)[number]

export interface TrailerVideo {
    /** YouTube video id. */
    key: string
    name: string
    type: TrailerType
    official: boolean
}

/** YouTube ids are 11 characters of [A-Za-z0-9_-]; anything else is not embedded. */
const YOUTUBE_KEY = /^[\w-]{11}$/

function isTrailerType(value: unknown): value is TrailerType {
    return typeof value === 'string' && (TRAILER_TYPES as readonly string[]).includes(value)
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return typeof value === 'object' && value !== null ? value as Record<string, unknown> : null
}

/**
 * Keeps YouTube trailers and teasers only; trailers before teasers, official
 * before unofficial, otherwise the TMDB order.
 */
export function filterTrailerVideos(raw: unknown): TrailerVideo[] {
    if (!Array.isArray(raw)) return []
    const result: TrailerVideo[] = []
    for (const entry of raw) {
        const video = asRecord(entry)
        if (!video) continue
        if (video.site !== undefined && video.site !== 'YouTube') continue
        if (!isTrailerType(video.type)) continue
        if (typeof video.key !== 'string' || !YOUTUBE_KEY.test(video.key)) continue
        result.push({
            key: video.key,
            name: typeof video.name === 'string' && video.name.trim() ? video.name.trim() : video.type,
            type: video.type,
            official: video.official === true,
        })
    }
    const rank = (video: TrailerVideo) => (video.type === 'Trailer' ? 0 : 2) + (video.official ? 0 : 1)
    return result
        .map((video, index) => ({ video, index }))
        .sort((a, b) => rank(a.video) - rank(b.video) || a.index - b.index)
        .map(entry => entry.video)
}

/**
 * Privacy-friendly embed URL (no cookies until the viewer plays the video).
 * `start`/`end` (seconds) trim a key-moment clip; playsinline keeps it inside
 * the sheet on iOS instead of jumping to fullscreen.
 */
export function youtubeEmbedUrl(key: string, range: { start?: number, end?: number } = {}): string {
    const params = new URLSearchParams({ autoplay: '1', rel: '0', playsinline: '1' })
    if (range.start) params.set('start', String(range.start))
    if (range.end) params.set('end', String(range.end))
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?${params.toString()}`
}
